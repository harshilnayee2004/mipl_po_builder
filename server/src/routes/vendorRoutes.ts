import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db';
import { AuthRequest } from '../middleware/authMiddleware';
import { serializeVendor } from '../utils/poHelpers';
import { isValidGstin, normalizeGstin, validateAndDeriveStateCode } from '../utils/gst';

const router = Router();

const vendorCreateSchema = z.object({
  name: z.string().trim().min(1, 'Vendor name is required').max(200),
  code: z.string().trim().min(1).max(60).optional(),
  contactPerson: z.string().trim().max(150).optional().default(''),
  email: z.string().trim().max(200).optional().default(''),
  phone: z.string().trim().max(50).optional().default(''),
  address: z.string().trim().max(500).optional().default(''),
  gstin: z.string().trim().max(30).optional().default(''),
  pan: z.string().trim().max(30).optional().default(''),
  state: z.string().trim().max(100).optional().default(''),
  stateCode: z.string().trim().max(10).optional().default(''),
  category: z.string().trim().max(100).optional().default('General'),
  status: z.enum(['Active', 'Inactive']).optional().default('Active'),
  rating: z.number().int().min(1).max(5).optional(),
  notes: z.string().trim().max(1000).optional(),
});

const vendorUpdateSchema = vendorCreateSchema.partial();

const vendorStatusSchema = z.object({
  status: z.enum(['Active', 'Inactive']),
});

// GET /api/vendors
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { search, status } = req.query;
    const where: any = {};

    if (status === 'Active' || status === 'Inactive') {
      where.status = status;
    }

    if (search && typeof search === 'string' && search.trim()) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { code: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { gstin: { contains: q, mode: 'insensitive' } },
      ];
    }

    const vendors = await prisma.vendor.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: vendors.map(serializeVendor) });
  } catch (error) {
    next(error);
  }
});

// GET /api/vendors/:id
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const vendor = await prisma.vendor.findUnique({ where: { id: req.params.id } });
    if (!vendor) {
      res.status(404).json({ success: false, error: 'Vendor not found' });
      return;
    }
    res.json({ success: true, data: serializeVendor(vendor) });
  } catch (error) {
    next(error);
  }
});

// POST /api/vendors
router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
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
        status: data.status,
        rating: data.rating,
        notes: data.notes,
      },
    });

    res.status(201).json({ success: true, data: serializeVendor(vendor) });
  } catch (error) {
    next(error);
  }
});

// PUT /api/vendors/:id
router.put('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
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

    const vendor = await prisma.vendor.update({
      where: { id: req.params.id },
      data: updateData,
    });

    res.json({ success: true, data: serializeVendor(vendor) });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/vendors/:id/status
router.patch('/:id/status', async (req: AuthRequest, res: Response, next: NextFunction) => {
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

    res.json({ success: true, data: serializeVendor(vendor) });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/vendors/:id (soft deactivate)
router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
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

    res.json({ success: true, message: 'Vendor deactivated', data: serializeVendor(vendor) });
  } catch (error) {
    next(error);
  }
});

export default router;
