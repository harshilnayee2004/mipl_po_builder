import { Router, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { z } from 'zod';
import { prisma } from '../config/db';
import { AuthRequest } from '../middleware/authMiddleware';
import {
  calculatePOFinancials,
  generateTempPoNumber,
  recalculateVendorTotals,
  serializeActivityLog,
  serializePurchaseOrder,
} from '../utils/poHelpers';
import {
  allocateNextPoNumber,
  PO_NUMBER_CONFIG,
  resolvePoProjectCode,
} from '../services/poNumberService';
import { createGoodsReceiptForPO } from '../services/goodsReceiptService';
import { StockLedgerError } from '../services/stockLedgerService';
import { normalizeGstin, resolveStateCode, resolveTaxType, validateAndDeriveStateCode } from '../utils/gst';
import { recordAudit, getClientIp } from '../services/auditService';

const router = Router();

/**
 * Phase 4 fix C: single PO read-access check shared by GET /:id and
 * GET /:id/receipts (admin, or a user with PO Builder module access).
 * The mount-level requireModuleAccess('po') enforces the same rule; keeping
 * it explicit here guarantees receipts can never diverge from the PO itself.
 */
function hasPoReadAccess(req: AuthRequest): boolean {
  return !!req.user && (req.user.isAdmin || req.user.hasPoAccess);
}

const UPLOADS_DIR = path.resolve(__dirname, '../../uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).replace(/[^a-zA-Z0-9.]/g, '');
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 10)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
});

const poItemSchema = z.object({
  productId: z.string().nullable().optional(),
  srNo: z.number().int().min(1).optional(),
  description: z.string().trim().min(1, 'Item description is required').max(2000),
  qty: z.number().min(0),
  unit: z.string().trim().min(1).max(40).optional().default('Pcs'),
  rate: z.number().min(0),
  discountPercent: z.number().min(0).max(100).optional().default(0),
  // Phase 5 step 2: per-line GST rate must be one of the Indian GST slabs
  taxPercent: z
    .number()
    .refine((v) => [0, 5, 12, 18, 28].includes(v), 'GST rate must be one of 0, 5, 12, 18 or 28')
    .optional()
    .default(18),
  hsnCode: z
    .string()
    .trim()
    .max(20)
    .refine((v) => v === '' || /^\d{4,8}$/.test(v), 'HSN/SAC code must be 4–8 digits')
    .optional()
    .default(''),
});

const milestoneSchema = z.object({
  id: z.string().optional(),
  percentage: z.number().min(0).max(100).optional().default(0),
  condition: z.string(),
  dueDate: z.string().optional().default(''),
});

const poStatusEnum = z.enum([
  'Draft',
  'Pending',
  'Approved',
  'Sent',
  'Partially Received',
  'Received',
  'Completed',
  'Cancelled',
]);

const poCreateSchema = z.object({
  poNumber: z.string().trim().max(120).optional(),
  poDate: z.string().trim().min(1, 'PO date is required').max(30),
  dateOfSupply: z.string().trim().min(1, 'Date of supply is required').max(30),
  reverseCharge: z.enum(['Y', 'N']).optional().default('N'),
  state: z.string().trim().max(100).optional().default('Gujarat'),
  stateCode: z.string().trim().max(10).optional().default('24'),
  panNo: z
    .string()
    .trim()
    .max(30)
    .transform((v) => v.toUpperCase())
    .refine((v) => v === '' || /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v), 'PAN must match format AAAAA9999A')
    .optional()
    .default(''),
  fax: z.string().trim().max(100).nullable().optional(),
  phone: z.string().trim().max(100).nullable().optional(),
  email: z
    .string()
    .trim()
    .max(200)
    .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Invalid company email address')
    .nullable()
    .optional(),
  currency: z.string().trim().max(10).optional().default('INR'),
  projectId: z.string().nullable().optional(),
  projectCode: z.string().trim().max(40).nullable().optional(),
  vendorId: z.string().nullable().optional(),
  vendorName: z.string().trim().min(1, 'Vendor name is required').max(200),
  contactPerson: z.string().trim().max(150).optional().default(''),
  vendorPhone: z.string().trim().max(50).optional().default(''),
  vendorEmail: z
    .string()
    .trim()
    .max(200)
    .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Invalid vendor email address')
    .optional()
    .default(''),
  vendorAddress: z.string().trim().max(500).optional().default(''),
  vendorGstNo: z.string().trim().max(40).optional().default(''),
  vendorState: z.string().trim().max(100).optional().default(''),
  deliveryAddress: z.string().trim().max(1000).optional().default(''),
  billingAddress: z.string().trim().max(1000).optional().default(''),
  taxRate: z.number().min(0).max(100).optional().default(18),
  amountInWords: z.string().trim().max(500).optional().default(''),
  paymentTermsMilestones: z.array(milestoneSchema).optional().default([]),
  termsAndConditions: z.array(z.string()).optional().default([]),
  notes: z.string().trim().max(2000).nullable().optional(),
  status: poStatusEnum.optional().default('Draft'),
  items: z.array(poItemSchema).min(1, 'At least one PO line item is required'),
});

const poUpdateSchema = poCreateSchema.partial();

const poStatusUpdateSchema = z.object({
  status: poStatusEnum,
});

// Phase 4 fix B: these statuses are derived from goods receipts and may only be
// set by the GRN service (createGoodsReceiptForPO), never via PUT/PATCH.
const GRN_ONLY_STATUSES = new Set(['Partially Received', 'Received']);

/**
 * Phase 5 step 2 + fix 4: resolve company state (from CompanySettings,
 * falling back to the PO payload snapshot) and vendor state into a tax
 * treatment. When the PO has a linked vendor record, the RECORD's GSTIN,
 * state and stateCode decide the tax type — not values typed on the PO
 * (payload values are only a fallback when the record has none). taxType is
 * null when the vendor state cannot be determined — finalise is blocked.
 */
async function resolvePoTaxContext(input: {
  companyState?: string | null;
  companyStateCode?: string | null;
  vendorState?: string | null;
  vendorGstNo?: string | null;
  vendorRecord?: { state?: string | null; stateCode?: string | null; gstin?: string | null } | null;
}) {
  const settings = await prisma.companySettings.findUnique({ where: { id: 'default' } });
  const companyState = settings?.state || input.companyState || '';
  const companyStateCode =
    resolveStateCode({ state: companyState, stateCode: settings?.stateCode || '', gstin: settings?.gstin }) ||
    (input.companyStateCode || '').trim() ||
    '';

  const vendorState = (input.vendorRecord?.state || '').trim() || (input.vendorState || '').trim();
  const vendorGstin = (input.vendorRecord?.gstin || '').trim() || (input.vendorGstNo || '').trim();
  const { taxType, vendorStateCode } = resolveTaxType({
    companyState,
    companyStateCode,
    vendorState,
    vendorStateCode:
      (input.vendorRecord?.stateCode || '').trim() ||
      resolveStateCode({ state: vendorState, gstin: vendorGstin }),
    vendorGstin,
  });

  return { companyState, companyStateCode, vendorStateCode, vendorState, vendorGstin, taxType };
}

const VENDOR_STATE_REQUIRED_ERROR =
  'Vendor state is required to finalise this Purchase Order: GST treatment (CGST/SGST or IGST) cannot be determined without the vendor state or GSTIN';

async function validateProductReferences(
  items: Array<{ productId?: string | null; srNo?: number; description?: string; qty?: number; unit?: string; rate?: number; discountPercent?: number; taxPercent?: number; hsnCode?: string }>,
  existingItems?: Array<{ productId?: string | null; srNo: number; description: string; qty: any; unit: string; rate: any; discountPercent: any; taxPercent: any; hsnCode?: string | null }>
): Promise<string | null> {
  const idsToCheck = new Set<string>();
  for (let i = 0; i < items.length; i++) {
    const pid = (items[i].productId || '').trim();
    if (!pid) continue;
    if (!existingItems) {
      idsToCheck.add(pid);
    } else {
      const orig = existingItems[i];
      const changed =
        !orig ||
        (orig.productId ?? null) !== pid ||
        items[i].description?.trim() !== orig.description ||
        Number(items[i].qty) !== Number(orig.qty) ||
        (items[i].unit ?? 'Pcs') !== orig.unit ||
        Number(items[i].rate) !== Number(orig.rate) ||
        Number(items[i].discountPercent ?? 0) !== Number(orig.discountPercent) ||
        Number(items[i].taxPercent ?? 18) !== Number(orig.taxPercent) ||
        (items[i].hsnCode ?? '') !== (orig.hsnCode || '');
      if (changed) idsToCheck.add(pid);
    }
  }
  if (idsToCheck.size === 0) return null;

  const products = await prisma.product.findMany({
    where: { id: { in: [...idsToCheck] } },
    select: { id: true, name: true, isActive: true },
  });
  const byId = new Map(products.map((p) => [p.id, p]));
  for (const pid of idsToCheck) {
    const prod = byId.get(pid);
    if (!prod) {
      return `Referenced productId '${pid}' does not exist`;
    }
    if (!prod.isActive) {
      return `Product "${prod.name}" is inactive and cannot be added to a Purchase Order`;
    }
  }
  return null;
}

async function resolveAndValidateVendorForFinalise(input: {
  resolvedVendorId: string | null;
  vendorRecord: { id: string; name: string; status: string; state: string; stateCode: string; gstin: string } | null;
  vendorGstNo: string;
}): Promise<
  | { ok: false; error: string }
  | { ok: true; vendorId: string; vendorRecord: { id: string; name: string; status: string; state: string; stateCode: string; gstin: string } }
> {
  if (input.resolvedVendorId && input.vendorRecord) {
    if (input.vendorRecord.status === 'Inactive') {
      return {
        ok: false,
        error: `Vendor "${input.vendorRecord.name}" is inactive and cannot be used to finalise a Purchase Order`,
      };
    }
    return { ok: true, vendorId: input.vendorRecord.id, vendorRecord: input.vendorRecord };
  }

  const normalized = normalizeGstin(input.vendorGstNo);
  if (!normalized) {
    return {
      ok: false,
      error: 'Finalising without selecting a vendor requires a GSTIN matching an active vendor',
    };
  }

  const matches = await prisma.vendor.findMany({
    where: { gstin: { equals: normalized, mode: 'insensitive' } },
  });
  const activeMatch = matches.find((v) => v.status === 'Active');
  if (activeMatch) {
    return { ok: true, vendorId: activeMatch.id, vendorRecord: activeMatch };
  }
  if (matches.length > 0) {
    return {
      ok: false,
      error: `Vendor "${matches[0].name}" (${matches[0].gstin}) is inactive and cannot be used to finalise a Purchase Order`,
    };
  }
  return {
    ok: false,
    error: `No active vendor matches GSTIN ${normalized}; select an active vendor or register one before finalising`,
  };
}

// Phase 6A step 4: compact PO snapshot for audit before/after payloads
function poAuditSnapshot(po: any) {
  return {
    poNumber: po.poNumber ?? null,
    status: po.status ?? null,
    vendorName: po.vendorName ?? null,
    vendorId: po.vendorId || null,
    projectId: po.projectId || null,
    grandTotal: Number(po.grandTotal ?? 0),
    taxType: po.taxType === 'INTER' ? 'INTER' : po.taxType ? 'INTRA' : null,
  };
}

// GET /api/purchase-orders/project-options
router.get('/project-options', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const projects = await prisma.project.findMany({
      select: { id: true, name: true, code: true },
      orderBy: { name: 'asc' },
    });
    res.json({ success: true, data: projects });
  } catch (error) {
    next(error);
  }
});

// GET /api/purchase-orders/activity-logs
router.get('/activity-logs', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const logs = await prisma.pOActivityLog.findMany({
      orderBy: { timestamp: 'desc' },
      take: 300,
    });
    res.json({ success: true, data: logs.map(serializeActivityLog) });
  } catch (error) {
    next(error);
  }
});

// GET /api/purchase-orders
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { status, vendorId, search } = req.query;
    const where: any = { isDeleted: false };

    if (status && typeof status === 'string' && status !== 'ALL') {
      where.status = status;
    }
    if (vendorId && typeof vendorId === 'string' && vendorId !== 'ALL') {
      where.vendorId = vendorId;
    }
    if (search && typeof search === 'string' && search.trim()) {
      const q = search.trim();
      where.OR = [
        { poNumber: { contains: q, mode: 'insensitive' } },
        { vendorName: { contains: q, mode: 'insensitive' } },
        { createdByName: { contains: q, mode: 'insensitive' } },
      ];
    }

    const pos = await prisma.purchaseOrder.findMany({
      where,
      include: {
        items: { orderBy: { srNo: 'asc' } },
        attachments: { orderBy: { uploadedAt: 'desc' } },
        goodsReceipts: {
          include: { lines: true },
          orderBy: { createdAt: 'desc' },
        },
        createdBy: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: pos.map(serializePurchaseOrder) });
  } catch (error) {
    next(error);
  }
});

// GET /api/purchase-orders/:id
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    if (!hasPoReadAccess(req)) {
      res.status(403).json({ success: false, error: 'Access denied: No access to PO Builder module' });
      return;
    }

    const po = await prisma.purchaseOrder.findFirst({
      where: { id: req.params.id, isDeleted: false },
      include: {
        items: { orderBy: { srNo: 'asc' } },
        attachments: { orderBy: { uploadedAt: 'desc' } },
        goodsReceipts: {
          include: { lines: true },
          orderBy: { createdAt: 'desc' },
        },
        activityLogs: { orderBy: { timestamp: 'desc' } },
        createdBy: { select: { id: true, name: true, email: true } },
      },
    });

    if (!po) {
      res.status(404).json({ success: false, error: 'Purchase Order not found' });
      return;
    }

    res.json({
      success: true,
      data: {
        ...serializePurchaseOrder(po),
        activityLogs: po.activityLogs.map(serializeActivityLog),
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/purchase-orders
router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = poCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message || 'Invalid Purchase Order payload',
      });
      return;
    }

    const data = parsed.data;
    const actorName = req.user!.name || req.user!.email;

    // Resolve vendorId if provided; reject inactive or missing vendor
    let resolvedVendorId: string | null = null;
    let vendorRecord: { id: string; name: string; status: string; state: string; stateCode: string; gstin: string } | null = null;
    if (data.vendorId) {
      const existingVendor = await prisma.vendor.findUnique({ where: { id: data.vendorId } });
      if (!existingVendor) {
        res.status(400).json({ success: false, error: 'Referenced vendorId does not exist' });
        return;
      }
      // Phase 6B step 1: inactive vendors cannot be used on new POs
      if (existingVendor.status === 'Inactive') {
        res.status(400).json({ success: false, error: 'Vendor is inactive and cannot be used on a new Purchase Order' });
        return;
      }
      resolvedVendorId = existingVendor.id;
      vendorRecord = existingVendor;
    }

    // Phase 6B fix 2: reject inactive productId on PO create
    const productError = await validateProductReferences(data.items);
    if (productError) {
      res.status(400).json({ success: false, error: productError });
      return;
    }

    // Phase 5 fix 3: reject unknown vendor states / GSTIN-state mismatches
    if ((data.vendorState || '').trim() || (data.vendorGstNo || '').trim()) {
      const stateCheck = validateAndDeriveStateCode({
        state: data.vendorState,
        gstin: data.vendorGstNo,
      });
      if (stateCheck.error) {
        res.status(400).json({ success: false, error: stateCheck.error });
        return;
      }
    }

    const isFinalisingCreate = data.status !== 'Draft' && data.status !== 'Cancelled';
    // Phase 6B fix 2: when finalising without vendorId, match active vendor by GSTIN (case-insensitive)
    if (isFinalisingCreate && !resolvedVendorId && (data.vendorGstNo || '').trim()) {
      const vendorMatch = await resolveAndValidateVendorForFinalise({
        resolvedVendorId: null,
        vendorRecord: null,
        vendorGstNo: data.vendorGstNo,
      });
      if (!vendorMatch.ok) {
        res.status(400).json({ success: false, error: vendorMatch.error });
        return;
      }
      resolvedVendorId = vendorMatch.vendorId;
      vendorRecord = vendorMatch.vendorRecord;
    }

    const taxContext = await resolvePoTaxContext({
      companyState: data.state,
      companyStateCode: data.stateCode,
      vendorState: data.vendorState,
      vendorGstNo: data.vendorGstNo,
      vendorRecord,
    });

    // Phase 5 step 2: block finalise when the vendor state is unknown
    if (isFinalisingCreate && !taxContext.taxType) {
      res.status(400).json({ success: false, error: VENDOR_STATE_REQUIRED_ERROR });
      return;
    }

    if (isFinalisingCreate) {
      const vendorFinaliseCheck = await resolveAndValidateVendorForFinalise({
        resolvedVendorId,
        vendorRecord,
        vendorGstNo: data.vendorGstNo,
      });
      if (!vendorFinaliseCheck.ok) {
        res.status(400).json({ success: false, error: vendorFinaliseCheck.error });
        return;
      }
      resolvedVendorId = vendorFinaliseCheck.vendorId;
      vendorRecord = vendorFinaliseCheck.vendorRecord;
    }

    const financials = calculatePOFinancials(data.items, data.taxRate, {
      taxType: taxContext.taxType ?? 'INTRA',
    });

    if (data.projectId) {
      const existingProject = await prisma.project.findUnique({ where: { id: data.projectId } });
      if (!existingProject) {
        res.status(400).json({ success: false, error: 'Referenced projectId does not exist' });
        return;
      }
    }

    const isFinalising = data.status !== 'Draft' && data.status !== 'Cancelled';

    const created = await prisma.$transaction(async (tx) => {
      const resolvedProject = await resolvePoProjectCode(tx, {
        projectId: data.projectId,
        projectCode: data.projectCode,
      });

      const poNumber = isFinalising
        ? (
            await allocateNextPoNumber(tx, {
              projectId: resolvedProject.projectId,
              projectCode: resolvedProject.projectCode,
            })
          ).poNumber
        : await generateTempPoNumber(tx);

      const po = await tx.purchaseOrder.create({
        data: {
          poNumber,
          poDate: data.poDate,
          dateOfSupply: data.dateOfSupply,
          reverseCharge: data.reverseCharge,
          state: isFinalisingCreate && taxContext.companyState ? taxContext.companyState : data.state,
          stateCode:
            isFinalisingCreate && taxContext.companyStateCode
              ? taxContext.companyStateCode
              : data.stateCode,
          panNo: data.panNo,
          fax: data.fax ?? null,
          phone: data.phone ?? null,
          email: data.email ?? null,
          currency: data.currency,
          projectId: resolvedProject.projectId,
          projectCode: resolvedProject.projectCode,
          vendorId: resolvedVendorId,
          vendorName: data.vendorName,
          contactPerson: data.contactPerson,
          vendorPhone: data.vendorPhone,
          vendorEmail: data.vendorEmail,
          vendorAddress: data.vendorAddress,
          // Phase 5 fix 4: snapshot the resolved (vendor-record-priority) values
          vendorGstNo: taxContext.vendorGstin || data.vendorGstNo,
          vendorState: taxContext.vendorState || data.vendorState,
          deliveryAddress: data.deliveryAddress,
          billingAddress: data.billingAddress,
          subtotal: financials.subtotal,
          taxRate: financials.taxRate,
          taxAmount: financials.taxAmount,
          cgstAmount: financials.cgstAmount,
          sgstAmount: financials.sgstAmount,
          igstAmount: financials.igstAmount,
          taxType: financials.taxType,
          vendorStateCode: taxContext.vendorStateCode,
          gstSplitStored: true,
          roundOff: financials.roundOff,
          grandTotal: financials.grandTotal,
          amountInWords: data.amountInWords,
          paymentTermsMilestones: data.paymentTermsMilestones,
          termsAndConditions: data.termsAndConditions,
          notes: data.notes ?? null,
          status: data.status,
          createdById: req.user!.id,
          createdByName: actorName,
          items: {
            create: financials.items,
          },
        },
        include: {
          items: { orderBy: { srNo: 'asc' } },
          attachments: true,
          goodsReceipts: {
            include: { lines: true },
            orderBy: { createdAt: 'desc' },
          },
          createdBy: { select: { id: true, name: true, email: true } },
        },
      });

      await tx.pOActivityLog.create({
        data: {
          poId: po.id,
          poNumber: po.poNumber,
          actorId: req.user!.id,
          actorName,
          action: 'Created',
          details: `Created Purchase Order (${po.status}) for ${po.vendorName} worth ₹${financials.grandTotal.toLocaleString('en-IN')}`,
        },
      });

      await recordAudit(tx, {
        userId: req.user!.id,
        action: isFinalising ? 'PO_FINALISED' : 'PO_CREATED',
        entityType: 'PurchaseOrder',
        entityId: po.id,
        summary: isFinalising
          ? `Finalised Purchase Order ${po.poNumber} for ${po.vendorName}`
          : `Created Purchase Order ${po.poNumber} for ${po.vendorName}`,
        after: poAuditSnapshot(po),
        ip: getClientIp(req),
      });

      await recalculateVendorTotals(tx, resolvedVendorId);

      return po;
    });

    res.status(201).json({ success: true, data: serializePurchaseOrder(created) });
  } catch (error: any) {
    if (error.code === 'P2002') {
      res.status(409).json({ success: false, error: 'A Purchase Order with this PO number already exists' });
      return;
    }
    next(error);
  }
});

// PUT /api/purchase-orders/:id
router.put('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = poUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message || 'Invalid Purchase Order update payload',
      });
      return;
    }

    // Phase 4 fix B: Partially Received / Received are set only by the GRN service.
    if (parsed.data.status && GRN_ONLY_STATUSES.has(parsed.data.status)) {
      res.status(400).json({
        success: false,
        error: `Status "${parsed.data.status}" can only be set by recording a goods receipt`,
      });
      return;
    }

    const existing = await prisma.purchaseOrder.findFirst({
      where: { id: req.params.id, isDeleted: false },
      include: {
        items: { orderBy: { srNo: 'asc' } },
        goodsReceipts: { select: { id: true } },
      },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: 'Purchase Order not found' });
      return;
    }

    const data = parsed.data;
    const actorName = req.user!.name || req.user!.email;
    const hasGoodsReceipts = existing.goodsReceipts.length > 0;

    let resolvedVendorId: string | null = existing.vendorId;
    if (data.vendorId !== undefined) {
      if (data.vendorId === null || data.vendorId === '') {
        resolvedVendorId = null;
      } else {
        const v = await prisma.vendor.findUnique({ where: { id: data.vendorId } });
        if (!v) {
          res.status(400).json({ success: false, error: 'Referenced vendorId does not exist' });
          return;
        }
        if (v.status === 'Inactive' && v.id !== existing.vendorId) {
          res.status(400).json({ success: false, error: 'Vendor is inactive and cannot be used on a Purchase Order' });
          return;
        }
        resolvedVendorId = v.id;
      }
    }

    // Phase 5 fix 2 (+ Phase 4 fix A): compare submitted lines with the stored
    // lines once — used both for the received-PO lock below and to decide
    // whether a non-Draft PO's GST split may be recalculated at all.
    const submittedItemsChanged =
      data.items !== undefined &&
      (data.items.length !== existing.items.length ||
        data.items.some((item, idx) => {
          const orig = existing.items[idx];
          return (
            (item.productId ?? null) !== (orig.productId ?? null) ||
            (item.srNo ?? idx + 1) !== orig.srNo ||
            item.description.trim() !== orig.description ||
            Number(item.qty) !== Number(orig.qty) ||
            (item.unit ?? 'Pcs') !== orig.unit ||
            Number(item.rate) !== Number(orig.rate) ||
            Number(item.discountPercent ?? 0) !== Number(orig.discountPercent) ||
            Number(item.taxPercent ?? 18) !== Number(orig.taxPercent) ||
            (item.hsnCode ?? '') !== (orig.hsnCode || '')
          );
        }));

    // Phase 4 fix A: once goods have been received, PO lines / project / vendor are locked.
    // Receipt lines and stock movements reference the original POItem rows, so they must
    // never be deleted/recreated (deleteMany would cascade-delete receipt history).
    if (hasGoodsReceipts) {
      const itemsChanged = submittedItemsChanged;
      const projectChanged =
        data.projectId !== undefined && (data.projectId || null) !== (existing.projectId || null);
      const vendorChanged =
        resolvedVendorId !== (existing.vendorId ?? null) ||
        (data.vendorName !== undefined && data.vendorName.trim() !== existing.vendorName);

      if (itemsChanged || projectChanged || vendorChanged) {
        const changedParts = [
          ...(itemsChanged ? ['items'] : []),
          ...(projectChanged ? ['project'] : []),
          ...(vendorChanged ? ['vendor'] : []),
        ];
        res.status(409).json({
          success: false,
          error: `Purchase Order lines are locked after goods receipt: ${changedParts.join(', ')} cannot be changed`,
        });
        return;
      }
    }

    // Phase 6B fix 2: reject inactive productId when adding or changing PO lines
    if (data.items !== undefined && !hasGoodsReceipts && submittedItemsChanged) {
      const productError = await validateProductReferences(data.items, existing.items);
      if (productError) {
        res.status(400).json({ success: false, error: productError });
        return;
      }
    }

    const itemsSource = hasGoodsReceipts
      ? existing.items.map((item) => ({
          productId: item.productId,
          srNo: item.srNo,
          description: item.description,
          qty: Number(item.qty),
          unit: item.unit,
          rate: Number(item.rate),
          discountPercent: Number(item.discountPercent),
          taxPercent: Number(item.taxPercent),
          hsnCode: item.hsnCode || '',
        }))
      : (data.items ??
        existing.items.map((item) => ({
          productId: item.productId,
          srNo: item.srNo,
          description: item.description,
          qty: Number(item.qty),
          unit: item.unit,
          rate: Number(item.rate),
          discountPercent: Number(item.discountPercent),
          taxPercent: Number(item.taxPercent),
          hsnCode: item.hsnCode || '',
        })));

    const wasDraftOrTemp =
      existing.status === 'Draft' ||
      existing.poNumber.startsWith(`${PO_NUMBER_CONFIG.tempPrefix}${PO_NUMBER_CONFIG.separator}`);
    const nextStatus = data.status ?? existing.status;
    const isFinalising = wasDraftOrTemp && nextStatus !== 'Draft' && nextStatus !== 'Cancelled';

    // Phase 5 step 2: GST split is (re)calculated only when finalising or
    // when lines are being written; otherwise stored values are preserved
    // (old POs are never recalculated on unrelated edits).
    // Phase 5 fix 3: reject unknown vendor states / GSTIN-state mismatches
    // on the effective (payload-or-stored) values when either is supplied.
    if ((data.vendorState || '').trim() || (data.vendorGstNo || '').trim()) {
      const stateCheck = validateAndDeriveStateCode({
        state: data.vendorState || existing.vendorState,
        gstin: data.vendorGstNo || existing.vendorGstNo,
      });
      if (stateCheck.error) {
        res.status(400).json({ success: false, error: stateCheck.error });
        return;
      }
    }

    let vendorRecordForTax = resolvedVendorId
      ? await prisma.vendor.findUnique({ where: { id: resolvedVendorId } })
      : null;

    const effectivePutVendorGst = (data.vendorGstNo || '').trim() || existing.vendorGstNo || '';
    if (isFinalising && !resolvedVendorId && effectivePutVendorGst) {
      const vendorMatch = await resolveAndValidateVendorForFinalise({
        resolvedVendorId: null,
        vendorRecord: null,
        vendorGstNo: effectivePutVendorGst,
      });
      if (!vendorMatch.ok) {
        res.status(400).json({ success: false, error: vendorMatch.error });
        return;
      }
      resolvedVendorId = vendorMatch.vendorId;
      vendorRecordForTax = vendorMatch.vendorRecord as any;
    }

    const taxContext = await resolvePoTaxContext({
      // Note: the partial update schema injects '' defaults for omitted
      // fields, so empty strings must fall back to the stored values.
      companyState: data.state || existing.state,
      companyStateCode: data.stateCode || existing.stateCode,
      vendorState: data.vendorState || existing.vendorState,
      vendorGstNo: data.vendorGstNo || existing.vendorGstNo,
      vendorRecord: vendorRecordForTax,
    });

    if (isFinalising && !taxContext.taxType) {
      res.status(400).json({ success: false, error: VENDOR_STATE_REQUIRED_ERROR });
      return;
    }

    if (isFinalising) {
      const vendorFinaliseCheck = await resolveAndValidateVendorForFinalise({
        resolvedVendorId,
        vendorRecord: vendorRecordForTax as any,
        vendorGstNo: effectivePutVendorGst,
      });
      if (!vendorFinaliseCheck.ok) {
        res.status(400).json({ success: false, error: vendorFinaliseCheck.error });
        return;
      }
      resolvedVendorId = vendorFinaliseCheck.vendorId;
      vendorRecordForTax = vendorFinaliseCheck.vendorRecord as any;
    }

    // Phase 5 fix 2: no silent recalculation. For a non-Draft PO the GST
    // split is recalculated only when the submitted lines actually differ
    // from the stored lines; the stored taxType is kept and re-resolved
    // only at finalise.
    const isNonDraftPO = !wasDraftOrTemp;
    const shouldRecalculateTaxSplit =
      isFinalising ||
      (!hasGoodsReceipts &&
        data.items !== undefined &&
        (!isNonDraftPO || submittedItemsChanged));

    const effectiveTaxType = isFinalising
      ? (taxContext.taxType ?? 'INTRA')
      : existing.taxType === 'INTER'
        ? 'INTER'
        : 'INTRA';

    const financials = calculatePOFinancials(itemsSource, data.taxRate ?? Number(existing.taxRate), {
      taxType: effectiveTaxType,
    });

    if (wasDraftOrTemp && data.projectId) {
      const existingProject = await prisma.project.findUnique({ where: { id: data.projectId } });
      if (!existingProject) {
        res.status(400).json({ success: false, error: 'Referenced projectId does not exist' });
        return;
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      // Never deleteMany POItems of a received PO: receipt lines reference these rows.
      if (data.items && !hasGoodsReceipts) {
        await tx.pOItem.deleteMany({ where: { poId: existing.id } });
      }

      // Phase 5 fix 2: when PUT finalises without submitted items, persist
      // the per-line GST splits on the existing POItem rows (as PATCH does).
      if (isFinalising && !data.items) {
        for (let i = 0; i < existing.items.length; i++) {
          const line = financials.items[i];
          if (!line) continue;
          await tx.pOItem.update({
            where: { id: existing.items[i].id },
            data: {
              cgstAmount: line.cgstAmount,
              sgstAmount: line.sgstAmount,
              igstAmount: line.igstAmount,
              taxAmount: line.taxAmount,
            },
          });
        }
      }

      const resolvedProject = wasDraftOrTemp
        ? await resolvePoProjectCode(tx, {
            projectId: data.projectId !== undefined ? data.projectId : existing.projectId,
            projectCode:
              data.projectId !== undefined
                ? data.projectCode
                : data.projectCode !== undefined
                  ? data.projectCode
                  : existing.projectCode,
          })
        : {
            projectId: existing.projectId,
            projectCode: existing.projectCode || PO_NUMBER_CONFIG.defaultProjectCode,
          };

      const assignedPoNumber = isFinalising
        ? (
            await allocateNextPoNumber(tx, {
              projectId: resolvedProject.projectId,
              projectCode: resolvedProject.projectCode,
            })
          ).poNumber
        : existing.poNumber;

      const po = await tx.purchaseOrder.update({
        where: { id: existing.id },
        data: {
          poNumber: assignedPoNumber,
          projectId: resolvedProject.projectId,
          projectCode: resolvedProject.projectCode,
          ...(data.poDate !== undefined ? { poDate: data.poDate } : {}),
          ...(data.dateOfSupply !== undefined ? { dateOfSupply: data.dateOfSupply } : {}),
          ...(data.reverseCharge !== undefined ? { reverseCharge: data.reverseCharge } : {}),
          ...(data.state !== undefined ? { state: data.state } : {}),
          ...(data.stateCode !== undefined ? { stateCode: data.stateCode } : {}),
          // Phase 5 step 2: at finalise the company state snapshot comes from
          // server-side CompanySettings, not the client payload.
          ...(isFinalising && taxContext.companyState ? { state: taxContext.companyState } : {}),
          ...(isFinalising && taxContext.companyStateCode
            ? { stateCode: taxContext.companyStateCode }
            : {}),
          ...(data.panNo !== undefined ? { panNo: data.panNo } : {}),
          ...(data.fax !== undefined ? { fax: data.fax } : {}),
          ...(data.phone !== undefined ? { phone: data.phone } : {}),
          ...(data.email !== undefined ? { email: data.email } : {}),
          ...(data.currency !== undefined ? { currency: data.currency } : {}),
          vendorId: resolvedVendorId,
          ...(data.vendorName !== undefined ? { vendorName: data.vendorName } : {}),
          ...(data.contactPerson !== undefined ? { contactPerson: data.contactPerson } : {}),
          ...(data.vendorPhone !== undefined ? { vendorPhone: data.vendorPhone } : {}),
          ...(data.vendorEmail !== undefined ? { vendorEmail: data.vendorEmail } : {}),
          ...(data.vendorAddress !== undefined ? { vendorAddress: data.vendorAddress } : {}),
          // Phase 5 fix 2: the partial schema injects '' defaults — never let
          // an omitted vendor GSTIN/state overwrite the stored values.
          ...(data.vendorGstNo ? { vendorGstNo: data.vendorGstNo } : {}),
          ...(data.vendorState ? { vendorState: data.vendorState } : {}),
          // Phase 5 fix 4: a linked vendor record's state/GSTIN win over typed PO values
          ...(vendorRecordForTax?.state ? { vendorState: taxContext.vendorState } : {}),
          ...(vendorRecordForTax?.gstin ? { vendorGstNo: taxContext.vendorGstin } : {}),
          ...(data.deliveryAddress !== undefined ? { deliveryAddress: data.deliveryAddress } : {}),
          ...(data.billingAddress !== undefined ? { billingAddress: data.billingAddress } : {}),
          // Phase 5 step 2: only recalculated totals/splits are written when
          // finalising or writing lines; otherwise stored values are kept.
          subtotal: shouldRecalculateTaxSplit ? financials.subtotal : Number(existing.subtotal),
          taxRate: shouldRecalculateTaxSplit ? financials.taxRate : Number(existing.taxRate),
          taxAmount: shouldRecalculateTaxSplit ? financials.taxAmount : Number(existing.taxAmount),
          cgstAmount: shouldRecalculateTaxSplit ? financials.cgstAmount : Number(existing.cgstAmount ?? 0),
          sgstAmount: shouldRecalculateTaxSplit ? financials.sgstAmount : Number(existing.sgstAmount ?? 0),
          igstAmount: shouldRecalculateTaxSplit ? financials.igstAmount : Number(existing.igstAmount ?? 0),
          taxType: shouldRecalculateTaxSplit
            ? financials.taxType
            : existing.taxType === 'INTER'
              ? 'INTER'
              : 'INTRA',
          vendorStateCode: shouldRecalculateTaxSplit
            ? taxContext.vendorStateCode
            : existing.vendorStateCode || '',
          gstSplitStored: shouldRecalculateTaxSplit ? true : existing.gstSplitStored === true,
          roundOff: shouldRecalculateTaxSplit ? financials.roundOff : Number(existing.roundOff),
          grandTotal: shouldRecalculateTaxSplit ? financials.grandTotal : Number(existing.grandTotal),
          ...(data.amountInWords !== undefined ? { amountInWords: data.amountInWords } : {}),
          ...(data.paymentTermsMilestones !== undefined
            ? { paymentTermsMilestones: data.paymentTermsMilestones }
            : {}),
          ...(data.termsAndConditions !== undefined
            ? { termsAndConditions: data.termsAndConditions }
            : {}),
          ...(data.notes !== undefined ? { notes: data.notes } : {}),
          ...(data.status !== undefined ? { status: data.status } : {}),
          ...(data.items && !hasGoodsReceipts ? { items: { create: financials.items } } : {}),
        },
        include: {
          items: { orderBy: { srNo: 'asc' } },
          attachments: { orderBy: { uploadedAt: 'desc' } },
          goodsReceipts: {
            include: { lines: true },
            orderBy: { createdAt: 'desc' },
          },
          createdBy: { select: { id: true, name: true, email: true } },
        },
      });

      await tx.pOActivityLog.create({
        data: {
          poId: po.id,
          poNumber: po.poNumber,
          actorId: req.user!.id,
          actorName,
          action: isFinalising ? 'Finalised' : 'Edited',
          details: isFinalising
            ? `Finalised Purchase Order and assigned number ${po.poNumber}.`
            : 'Updated Purchase Order details.',
        },
      });

      await recordAudit(tx, {
        userId: req.user!.id,
        action: isFinalising ? 'PO_FINALISED' : 'PO_UPDATED',
        entityType: 'PurchaseOrder',
        entityId: po.id,
        summary: isFinalising
          ? `Finalised Purchase Order ${po.poNumber}`
          : `Updated Purchase Order ${po.poNumber}`,
        before: poAuditSnapshot(existing),
        after: poAuditSnapshot(po),
        ip: getClientIp(req),
      });

      if (existing.vendorId && existing.vendorId !== resolvedVendorId) {
        await recalculateVendorTotals(tx, existing.vendorId);
      }
      await recalculateVendorTotals(tx, resolvedVendorId);

      return po;
    });

    res.json({ success: true, data: serializePurchaseOrder(updated) });
  } catch (error: any) {
    if (error.code === 'P2002') {
      res.status(409).json({ success: false, error: 'A Purchase Order with this PO number already exists' });
      return;
    }
    next(error);
  }
});

// PATCH /api/purchase-orders/:id/status
router.patch('/:id/status', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = poStatusUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'Invalid PO status value' });
      return;
    }

    // Phase 4 fix B: Partially Received / Received are set only by the GRN service.
    if (GRN_ONLY_STATUSES.has(parsed.data.status)) {
      res.status(400).json({
        success: false,
        error: `Status "${parsed.data.status}" can only be set by recording a goods receipt`,
      });
      return;
    }

    const existing = await prisma.purchaseOrder.findFirst({
      where: { id: req.params.id, isDeleted: false },
      include: { items: { orderBy: { srNo: 'asc' } } },
    });
    if (!existing) {
      res.status(404).json({ success: false, error: 'Purchase Order not found' });
      return;
    }

    const nextStatus = parsed.data.status;
    const actorName = req.user!.name || req.user!.email;
    const wasDraftOrTemp =
      existing.status === 'Draft' ||
      existing.poNumber.startsWith(`${PO_NUMBER_CONFIG.tempPrefix}${PO_NUMBER_CONFIG.separator}`);
    const isFinalising = wasDraftOrTemp && nextStatus !== 'Draft' && nextStatus !== 'Cancelled';

    // Phase 5 step 2: finalising via PATCH also requires a known vendor
    // state, and stores the server-calculated GST split on the PO/lines.
    let taxContext: Awaited<ReturnType<typeof resolvePoTaxContext>> | null = null;
    let resolvedPatchVendorId: string | null = existing.vendorId;
    if (isFinalising) {
      let vendorRecordForTax = existing.vendorId
        ? await prisma.vendor.findUnique({ where: { id: existing.vendorId } })
        : null;
      if (!resolvedPatchVendorId && (existing.vendorGstNo || '').trim()) {
        const vendorMatch = await resolveAndValidateVendorForFinalise({
          resolvedVendorId: null,
          vendorRecord: null,
          vendorGstNo: existing.vendorGstNo,
        });
        if (!vendorMatch.ok) {
          res.status(400).json({ success: false, error: vendorMatch.error });
          return;
        }
        resolvedPatchVendorId = vendorMatch.vendorId;
        vendorRecordForTax = vendorMatch.vendorRecord as any;
      }
      taxContext = await resolvePoTaxContext({
        companyState: existing.state,
        companyStateCode: existing.stateCode,
        vendorState: existing.vendorState,
        vendorGstNo: existing.vendorGstNo,
        vendorRecord: vendorRecordForTax,
      });
      if (!taxContext.taxType) {
        res.status(400).json({ success: false, error: VENDOR_STATE_REQUIRED_ERROR });
        return;
      }
      const vendorFinaliseCheck = await resolveAndValidateVendorForFinalise({
        resolvedVendorId: resolvedPatchVendorId,
        vendorRecord: vendorRecordForTax as any,
        vendorGstNo: existing.vendorGstNo,
      });
      if (!vendorFinaliseCheck.ok) {
        res.status(400).json({ success: false, error: vendorFinaliseCheck.error });
        return;
      }
      resolvedPatchVendorId = vendorFinaliseCheck.vendorId;
    }
    const actionType = isFinalising
      ? 'Finalised'
      : nextStatus === 'Approved'
        ? 'Approved'
        : nextStatus === 'Sent'
          ? 'Sent'
          : 'Status Changed';

    const updated = await prisma.$transaction(async (tx) => {
      const assignedPoNumber = isFinalising
        ? (
            await allocateNextPoNumber(tx, {
              projectId: existing.projectId,
              projectCode: existing.projectCode,
            })
          ).poNumber
        : existing.poNumber;

      // Phase 5 step 2: persist per-line + total GST split at finalise.
      let splitData: Record<string, unknown> = {};
      if (isFinalising && taxContext) {
        const financials = calculatePOFinancials(
          existing.items.map((item) => ({
            productId: item.productId,
            srNo: item.srNo,
            description: item.description,
            qty: Number(item.qty),
            unit: item.unit,
            rate: Number(item.rate),
            discountPercent: Number(item.discountPercent),
            taxPercent: Number(item.taxPercent),
          })),
          Number(existing.taxRate),
          { taxType: taxContext.taxType ?? 'INTRA' }
        );
        for (let i = 0; i < existing.items.length; i++) {
          const line = financials.items[i];
          await tx.pOItem.update({
            where: { id: existing.items[i].id },
            data: {
              cgstAmount: line.cgstAmount,
              sgstAmount: line.sgstAmount,
              igstAmount: line.igstAmount,
              taxAmount: line.taxAmount,
            },
          });
        }
        splitData = {
          subtotal: financials.subtotal,
          taxRate: financials.taxRate,
          taxAmount: financials.taxAmount,
          cgstAmount: financials.cgstAmount,
          sgstAmount: financials.sgstAmount,
          igstAmount: financials.igstAmount,
          taxType: financials.taxType,
          vendorStateCode: taxContext.vendorStateCode,
          // Phase 5 fix 4: snapshot record-resolved vendor state/GSTIN
          vendorId: resolvedPatchVendorId,
          vendorState: taxContext.vendorState,
          vendorGstNo: taxContext.vendorGstin,
          gstSplitStored: true,
          roundOff: financials.roundOff,
          grandTotal: financials.grandTotal,
          ...(taxContext.companyState ? { state: taxContext.companyState } : {}),
          ...(taxContext.companyStateCode ? { stateCode: taxContext.companyStateCode } : {}),
        };
      }

      const po = await tx.purchaseOrder.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          poNumber: assignedPoNumber,
          ...splitData,
        },
        include: {
          items: { orderBy: { srNo: 'asc' } },
          attachments: { orderBy: { uploadedAt: 'desc' } },
          goodsReceipts: {
            include: { lines: true },
            orderBy: { createdAt: 'desc' },
          },
          createdBy: { select: { id: true, name: true, email: true } },
        },
      });

      await tx.pOActivityLog.create({
        data: {
          poId: po.id,
          poNumber: po.poNumber,
          actorId: req.user!.id,
          actorName,
          action: actionType,
          details: `Status changed from ${existing.status} to ${nextStatus}`,
        },
      });

      await recordAudit(tx, {
        userId: req.user!.id,
        action: isFinalising ? 'PO_FINALISED' : 'PO_STATUS_CHANGED',
        entityType: 'PurchaseOrder',
        entityId: po.id,
        summary: isFinalising
          ? `Finalised Purchase Order ${po.poNumber} (${existing.status} -> ${nextStatus})`
          : `Purchase Order ${po.poNumber} status ${existing.status} -> ${nextStatus}`,
        before: poAuditSnapshot(existing),
        after: poAuditSnapshot(po),
        ip: getClientIp(req),
      });

      await recalculateVendorTotals(tx, po.vendorId);

      return po;
    });

    res.json({ success: true, data: serializePurchaseOrder(updated) });
  } catch (error) {
    next(error);
  }
});

const receiveGoodsSchema = z.object({
  receivedDate: z.string().trim().max(30).optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  lines: z
    .array(
      z.object({
        poItemId: z.string().trim().min(1),
        qtyReceived: z.coerce.number().positive('Received quantity must be positive'),
      })
    )
    .min(1, 'Select at least one line item with quantity > 0'),
});

// GET /api/purchase-orders/:id/receipts
router.get('/:id/receipts', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    // Phase 4 fix C: same access check as GET /:id
    if (!hasPoReadAccess(req)) {
      res.status(403).json({ success: false, error: 'Access denied: No access to PO Builder module' });
      return;
    }

    const po = await prisma.purchaseOrder.findFirst({
      where: { id: req.params.id, isDeleted: false },
      select: { id: true },
    });
    if (!po) {
      res.status(404).json({ success: false, error: 'Purchase Order not found' });
      return;
    }

    const receipts = await prisma.goodsReceipt.findMany({
      where: { poId: po.id },
      include: {
        lines: {
          include: {
            poItem: true,
            inventoryItem: {
              include: { project: { select: { id: true, name: true, code: true } } },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      success: true,
      data: receipts.map((grn) => ({
        ...grn,
        lines: grn.lines.map((l) => ({
          ...l,
          qtyReceived: Number(l.qtyReceived),
        })),
      })),
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/purchase-orders/:id/receipts (Create GRN + add IN stock movements)
router.post('/:id/receipts', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = receiveGoodsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message || 'Invalid goods receipt payload',
      });
      return;
    }

    const result = await createGoodsReceiptForPO({
      poId: req.params.id,
      receivedDate: parsed.data.receivedDate,
      notes: parsed.data.notes,
      lines: parsed.data.lines,
      ip: getClientIp(req),
      actor: {
        id: req.user!.id,
        name: req.user!.name,
        email: req.user!.email,
        isAdmin: req.user!.isAdmin,
        hasImsAccess: req.user!.hasImsAccess,
      },
    });

    res.status(201).json({
      success: true,
      data: {
        grn: {
          ...result.grn,
          lines: result.grn.lines.map((l: any) => ({
            ...l,
            qtyReceived: Number(l.qtyReceived),
          })),
        },
        purchaseOrder: serializePurchaseOrder(result.purchaseOrder),
      },
    });
  } catch (error: any) {
    if (error instanceof StockLedgerError) {
      res.status(error.statusCode).json({ success: false, error: error.message });
      return;
    }
    next(error);
  }
});

// DELETE /api/purchase-orders/:id (soft delete / cancel + reverse vendor totals)
router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const existing = await prisma.purchaseOrder.findFirst({
      where: { id: req.params.id, isDeleted: false },
      include: { goodsReceipts: { select: { id: true } } },
    });
    if (!existing) {
      res.status(404).json({ success: false, error: 'Purchase Order not found' });
      return;
    }

    // Phase 4 fix A: a PO with goods receipts (and the stock it created) cannot be deleted.
    if (existing.goodsReceipts.length > 0) {
      res.status(409).json({
        success: false,
        error: 'Purchase Order cannot be deleted after goods receipt',
      });
      return;
    }

    const actorName = req.user!.name || req.user!.email;

    await prisma.$transaction(async (tx) => {
      await tx.purchaseOrder.update({
        where: { id: existing.id },
        data: {
          isDeleted: true,
          deletedAt: new Date(),
          status: 'Cancelled',
        },
      });

      await tx.pOActivityLog.create({
        data: {
          poId: existing.id,
          poNumber: existing.poNumber,
          actorId: req.user!.id,
          actorName,
          action: 'Status Changed',
          details: 'Purchase Order deleted / cancelled',
        },
      });

      await recordAudit(tx, {
        userId: req.user!.id,
        action: 'PO_DELETED',
        entityType: 'PurchaseOrder',
        entityId: existing.id,
        summary: `Deleted Purchase Order ${existing.poNumber}`,
        before: poAuditSnapshot(existing),
        after: { poNumber: existing.poNumber, status: 'Cancelled', isDeleted: true },
        ip: getClientIp(req),
      });

      await recalculateVendorTotals(tx, existing.vendorId);
    });

    res.json({ success: true, message: `Purchase Order ${existing.poNumber} deleted` });
  } catch (error) {
    next(error);
  }
});

// POST /api/purchase-orders/:id/attachments - Upload file to server/uploads and save metadata
router.post(
  '/:id/attachments',
  upload.single('file'),
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const po = await prisma.purchaseOrder.findFirst({
        where: { id: req.params.id, isDeleted: false },
      });

      if (!po) {
        if (req.file && fs.existsSync(req.file.path)) {
          fs.unlinkSync(req.file.path);
        }
        res.status(404).json({ success: false, error: 'Purchase Order not found' });
        return;
      }

      if (!req.file) {
        res.status(400).json({ success: false, error: 'File is required' });
        return;
      }

      const actorName = req.user!.name || req.user!.email;

      const attachment = await prisma.$transaction(async (tx) => {
        const created = await tx.pOAttachment.create({
          data: {
            poId: po.id,
            name: req.file!.originalname,
            storedName: req.file!.filename,
            mimeType: req.file!.mimetype || 'application/octet-stream',
            size: req.file!.size,
            uploadedById: req.user!.id,
          },
        });

        await tx.pOActivityLog.create({
          data: {
            poId: po.id,
            poNumber: po.poNumber,
            actorId: req.user!.id,
            actorName,
            action: 'Attachment Uploaded',
            details: `Uploaded attachment "${req.file!.originalname}"`,
          },
        });

        return created;
      });

      res.status(201).json({
        success: true,
        data: {
          id: attachment.id,
          name: attachment.name,
          size: attachment.size,
          type: attachment.mimeType,
          uploadedAt: attachment.uploadedAt,
          url: `/api/purchase-orders/${po.id}/attachments/${attachment.id}`,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/purchase-orders/:id/attachments/:attachmentId
router.get('/:id/attachments/:attachmentId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const attachment = await prisma.pOAttachment.findFirst({
      where: {
        id: req.params.attachmentId,
        poId: req.params.id,
      },
    });
    if (!attachment) {
      res.status(404).json({ success: false, error: 'Attachment not found' });
      return;
    }

    const filePath = path.resolve(UPLOADS_DIR, path.basename(attachment.storedName));
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ success: false, error: 'Attachment file missing on server' });
      return;
    }

    res.download(filePath, attachment.name);
  } catch (error) {
    next(error);
  }
});

// DELETE /api/purchase-orders/:id/attachments/:attachmentId
router.delete('/:id/attachments/:attachmentId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const attachment = await prisma.pOAttachment.findFirst({
      where: {
        id: req.params.attachmentId,
        poId: req.params.id,
      },
    });
    if (!attachment) {
      res.status(404).json({ success: false, error: 'Attachment not found' });
      return;
    }

    await prisma.pOAttachment.delete({ where: { id: attachment.id } });

    const filePath = path.resolve(UPLOADS_DIR, path.basename(attachment.storedName));
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    res.json({ success: true, message: 'Attachment deleted' });
  } catch (error) {
    next(error);
  }
});

export default router;
