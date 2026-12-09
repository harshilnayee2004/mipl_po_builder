import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db';
import { AuthRequest } from '../middleware/authMiddleware';
import { serializeVendor } from '../utils/poHelpers';
import {
  isValidGstin,
  normalizeGstin,
  validateAndDeriveStateCode,
  stateCodeForStateName,
  stateCodeFromGstin,
  GST_STATE_CODES,
} from '../utils/gst';
import { requireAdmin, requireAdminOrTL } from '../middleware/permissionsMiddleware';
import { recordAudit, getClientIp } from '../services/auditService';

const router = Router();

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const optionalEmailSchema = z
  .string()
  .trim()
  .max(200)
  .refine((v) => v === '' || EMAIL_REGEX.test(v), 'Invalid email address');

const optionalPanSchema = z
  .string()
  .trim()
  .max(30)
  .transform((v) => v.toUpperCase())
  .refine((v) => v === '' || PAN_REGEX.test(v), 'PAN must match format AAAAA9999A');

function vendorAuditSnapshot(v: any) {
  return {
    name: v.name,
    code: v.code,
    gstin: v.gstin || '',
    pan: v.pan || '',
    state: v.state || '',
    stateCode: v.stateCode || '',
    status: v.status,
    contactPerson: v.contactPerson || '',
    email: v.email || '',
    phone: v.phone || '',
    address: v.address || '',
    paymentTerms: v.paymentTerms || '',
  };
}

const vendorCreateSchema = z.object({
  name: z.string().trim().min(1, 'Vendor name is required').max(200),
  code: z.string().trim().min(1).max(60).optional(),
  contactPerson: z.string().trim().max(150).optional().default(''),
  email: optionalEmailSchema.optional().default(''),
  phone: z.string().trim().max(50).optional().default(''),
  address: z.string().trim().max(500).optional().default(''),
  gstin: z.string().trim().max(30).optional().default(''),
  pan: optionalPanSchema.optional().default(''),
  state: z.string().trim().max(100).optional().default(''),
  stateCode: z.string().trim().max(10).optional().default(''),
  category: z.string().trim().max(100).optional().default('General'),
  paymentTerms: z.string().trim().max(1000).optional().default(''),
  status: z.enum(['Active', 'Inactive']).optional().default('Active'),
  rating: z.number().int().min(1).max(5).optional(),
  notes: z.string().trim().max(1000).optional(),
});

const vendorUpdateSchema = vendorCreateSchema.partial();

const vendorStatusSchema = z.object({
  status: z.enum(['Active', 'Inactive']),
});

// GET /api/vendors
// Phase 6B step 1: inactive vendors are hidden by default (so they do not
// appear on new POs); ?status=Inactive or ?status=ALL opts back in. Optional
// ?page=&limit= pagination (meta returned only when requested, for compatibility).
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { search, status, page: pageParam, limit: limitParam } = req.query;
    const where: any = {};

    if (status === 'Active' || status === 'Inactive') {
      where.status = status;
    } else if (status !== 'ALL') {
      where.status = 'Active';
    }

    if (search && typeof search === 'string' && search.trim()) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { code: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { gstin: { contains: q, mode: 'insensitive' } },
        { contactPerson: { contains: q, mode: 'insensitive' } },
      ];
    }

    const paginated = pageParam !== undefined || limitParam !== undefined;
    if (!paginated) {
      const vendors = await prisma.vendor.findMany({ where, orderBy: { createdAt: 'desc' } });
      res.json({ success: true, data: vendors.map(serializeVendor) });
      return;
    }

    const page = Math.max(1, parseInt(String(pageParam || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(limitParam || '25'), 10) || 25));
    const [total, vendors] = await prisma.$transaction([
      prisma.vendor.count({ where }),
      prisma.vendor.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    res.json({
      success: true,
      data: vendors.map(serializeVendor),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/vendors/data-issues (Admin only — Phase 6B step 2)
// Read-only report of vendors with missing/invalid state or GSTIN and
// duplicate vendors (same GSTIN or same name), so they can be fixed by hand.
// Nothing is auto-changed. NOTE: registered before /:id on purpose.
router.get('/data-issues', requireAdmin, async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const vendors = await prisma.vendor.findMany({
      select: { id: true, name: true, code: true, gstin: true, state: true, stateCode: true, status: true },
      orderBy: { name: 'asc' },
    });

    const missingOrInvalid = vendors
      .map((v) => {
        const issues: string[] = [];
        const state = (v.state || '').trim();
        const gstin = normalizeGstin(v.gstin);
        const codeForName = state ? stateCodeForStateName(state) : '';

        if (state && !codeForName) issues.push(`Unknown state "${state}"`);
        if (!state && !gstin) issues.push('Missing state and GSTIN');
        if (!gstin) {
          issues.push('Missing GSTIN');
        } else if (!isValidGstin(gstin)) {
          issues.push('Invalid GSTIN format');
        } else {
          const prefix = stateCodeFromGstin(gstin);
          if (!GST_STATE_CODES.has(prefix)) {
            issues.push('Invalid GSTIN state prefix');
          } else if (codeForName && prefix !== codeForName) {
            issues.push('GSTIN prefix does not match state');
          }
        }
        const derived = gstin ? stateCodeFromGstin(gstin) : codeForName;
        if (derived && v.stateCode && derived !== v.stateCode) {
          issues.push('State code does not match GSTIN/state');
        }

        return { ...v, issues };
      })
      .filter((v) => v.issues.length > 0);

    const groupBy = (keyFn: (v: (typeof vendors)[number]) => string) => {
      const groups = new Map<string, typeof vendors>();
      for (const v of vendors) {
        const key = keyFn(v);
        if (!key) continue;
        const list = groups.get(key) || [];
        list.push(v);
        groups.set(key, list);
      }
      return [...groups.entries()].filter(([, list]) => list.length > 1);
    };

    const duplicates = [
      ...groupBy((v) => normalizeGstin(v.gstin)).map(([key, list]) => ({
        type: 'gstin' as const,
        key,
        vendors: list.map((v) => ({ id: v.id, name: v.name, code: v.code, gstin: v.gstin, state: v.state })),
      })),
      ...groupBy((v) => (v.name || '').trim().toLowerCase()).map(([key, list]) => ({
        type: 'name' as const,
        key,
        vendors: list.map((v) => ({ id: v.id, name: v.name, code: v.code, gstin: v.gstin, state: v.state })),
      })),
    ];

    res.json({ success: true, data: { missingOrInvalid, duplicates } });
  } catch (error) {
    next(error);
  }
});

// GET /api/vendors/:id — detail including PO history (totals are on the vendor row)
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const vendor = await prisma.vendor.findUnique({
      where: { id: req.params.id },
      include: {
        purchaseOrders: {
          where: { isDeleted: false },
          select: { id: true, poNumber: true, status: true, grandTotal: true, poDate: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!vendor) {
      res.status(404).json({ success: false, error: 'Vendor not found' });
      return;
    }
    const { purchaseOrders, ...vendorFields } = vendor as any;
    res.json({
      success: true,
      data: {
        ...serializeVendor(vendorFields),
        purchaseOrders: purchaseOrders.map((po: any) => ({ ...po, grandTotal: Number(po.grandTotal ?? 0) })),
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/vendors (Admin/TL only — Phase 6B step 1)
router.post('/', requireAdminOrTL, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = vendorCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message || 'Invalid vendor payload',
      });
      return;
    }

    const data = { ...parsed.data };

    // Phase 5 step 1: GSTIN is optional, but validated when given; the
    // vendor state code is derived from its first 2 digits when present.
    data.gstin = normalizeGstin(data.gstin);
    if (!isValidGstin(data.gstin)) {
      res.status(400).json({ success: false, error: 'Invalid GSTIN format' });
      return;
    }
    // Phase 5 fix 3: unknown state names / GSTIN prefixes / mismatches rejected
    const stateCheck = validateAndDeriveStateCode({
      state: data.state,
      stateCode: data.stateCode,
      gstin: data.gstin,
    });
    if (stateCheck.error) {
      res.status(400).json({ success: false, error: stateCheck.error });
      return;
    }
    data.stateCode = stateCheck.stateCode;

    const code =
      data.code ||
      `VEND-${data.name.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || 'GEN'}-${Date.now().toString().slice(-4)}`;

    const existingCode = await prisma.vendor.findUnique({ where: { code } });
    if (existingCode) {
      res.status(400).json({ success: false, error: `Vendor code '${code}' already exists` });
      return;
    }

    // Phase 6B step 1 + fix 3: duplicate GSTIN (case-insensitive) rejected
    if (data.gstin) {
      const duplicateGstin = await prisma.vendor.findFirst({
        where: { gstin: { equals: data.gstin, mode: 'insensitive' } },
      });
      if (duplicateGstin) {
        res.status(409).json({ success: false, error: `A vendor with GSTIN ${data.gstin} already exists` });
        return;
      }
    }

    const vendor = await prisma.vendor.create({
      data: {
        name: data.name,
        code,
        contactPerson: data.contactPerson,
        email: data.email,
        phone: data.phone,
        address: data.address,
        gstin: data.gstin,
        pan: data.pan,
        state: data.state,
        stateCode: data.stateCode,
        category: data.category,
        paymentTerms: data.paymentTerms,
        status: data.status,
        rating: data.rating,
        notes: data.notes,
      },
    });

    await recordAudit(prisma, {
      userId: req.user!.id,
      action: 'VENDOR_CREATED',
      entityType: 'Vendor',
      entityId: vendor.id,
      summary: `Created vendor ${vendor.name}`,
      after: vendorAuditSnapshot(vendor),
      ip: getClientIp(req),
    });

    res.status(201).json({ success: true, data: serializeVendor(vendor) });
  } catch (error) {
    next(error);
  }
});

// PUT /api/vendors/:id (Admin/TL only — Phase 6B step 1)
router.put('/:id', requireAdminOrTL, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = vendorUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message || 'Invalid vendor update payload',
      });
      return;
    }

    const existing = await prisma.vendor.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      res.status(404).json({ success: false, error: 'Vendor not found' });
      return;
    }

    // Phase 5 step 1: only apply fields actually present in the payload
    // (the partial schema carries defaults for omitted fields).
    const updateData: Record<string, unknown> = {};
    for (const key of Object.keys(req.body || {})) {
      if (key in parsed.data) {
        (updateData as any)[key] = (parsed.data as any)[key];
      }
    }

    if (updateData.gstin !== undefined) {
      updateData.gstin = normalizeGstin(updateData.gstin as string);
      if (!isValidGstin(updateData.gstin as string)) {
        res.status(400).json({ success: false, error: 'Invalid GSTIN format' });
        return;
      }
    }
    // Phase 5 fix 3: validate the effective state/GSTIN combination and
    // re-derive stateCode whenever state or GSTIN changes.
    if (
      updateData.state !== undefined ||
      updateData.gstin !== undefined ||
      updateData.stateCode !== undefined
    ) {
      const stateCheck = validateAndDeriveStateCode({
        state: (updateData.state as string | undefined) ?? existing.state,
        stateCode: (updateData.stateCode as string | undefined) ?? existing.stateCode,
        gstin: (updateData.gstin as string | undefined) ?? existing.gstin,
      });
      if (stateCheck.error) {
        res.status(400).json({ success: false, error: stateCheck.error });
        return;
      }
      updateData.stateCode = stateCheck.stateCode;
    }

    // Phase 6B step 1 + fix 3: duplicate GSTIN (case-insensitive) against a different vendor is rejected
    const effectiveGstin = (updateData.gstin as string | undefined) ?? existing.gstin;
    if (effectiveGstin) {
      const duplicateGstin = await prisma.vendor.findFirst({
        where: { gstin: { equals: effectiveGstin, mode: 'insensitive' }, id: { not: existing.id } },
      });
      if (duplicateGstin) {
        res.status(409).json({ success: false, error: `A vendor with GSTIN ${effectiveGstin} already exists` });
        return;
      }
    }

    const vendor = await prisma.vendor.update({
      where: { id: req.params.id },
      data: updateData,
    });

    await recordAudit(prisma, {
      userId: req.user!.id,
      action: 'VENDOR_UPDATED',
      entityType: 'Vendor',
      entityId: vendor.id,
      summary: `Updated vendor ${vendor.name}`,
      before: vendorAuditSnapshot(existing),
      after: vendorAuditSnapshot(vendor),
      ip: getClientIp(req),
    });

    res.json({ success: true, data: serializeVendor(vendor) });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/vendors/:id/status (Admin/TL only)
router.patch('/:id/status', requireAdminOrTL, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = vendorStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Status must be Active or Inactive' });
      return;
    }

    const existing = await prisma.vendor.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      res.status(404).json({ success: false, error: 'Vendor not found' });
      return;
    }

    const vendor = await prisma.vendor.update({
      where: { id: req.params.id },
      data: { status: parsed.data.status },
    });

    await recordAudit(prisma, {
      userId: req.user!.id,
      action: parsed.data.status === 'Inactive' ? 'VENDOR_DEACTIVATED' : 'VENDOR_UPDATED',
      entityType: 'Vendor',
      entityId: vendor.id,
      summary: `Vendor ${vendor.name} status ${existing.status} -> ${vendor.status}`,
      before: vendorAuditSnapshot(existing),
      after: vendorAuditSnapshot(vendor),
      ip: getClientIp(req),
    });

    res.json({ success: true, data: serializeVendor(vendor) });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/vendors/:id (soft deactivate — Admin/TL only)
router.delete('/:id', requireAdminOrTL, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const existing = await prisma.vendor.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      res.status(404).json({ success: false, error: 'Vendor not found' });
      return;
    }

    const vendor = await prisma.vendor.update({
      where: { id: req.params.id },
      data: { status: 'Inactive' },
    });

    await recordAudit(prisma, {
      userId: req.user!.id,
      action: 'VENDOR_DEACTIVATED',
      entityType: 'Vendor',
      entityId: vendor.id,
      summary: `Deactivated vendor ${vendor.name}`,
      before: vendorAuditSnapshot(existing),
      after: vendorAuditSnapshot(vendor),
      ip: getClientIp(req),
    });

    res.json({ success: true, message: 'Vendor deactivated', data: serializeVendor(vendor) });
  } catch (error) {
    next(error);
  }
});

export default router;
