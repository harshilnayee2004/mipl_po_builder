import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db';
import { AuthRequest } from '../middleware/authMiddleware';
import { serializeProduct } from '../utils/poHelpers';
import { requireAdminOrTL } from '../middleware/permissionsMiddleware';
import { recordAudit, getClientIp } from '../services/auditService';

const router = Router();

const productCreateSchema = z.object({
  code: z.string().trim().min(1).max(60).optional(),
  name: z.string().trim().min(1, 'Product name is required').max(200),
  description: z.string().trim().max(1000).optional().default(''),
  // Phase 6B step 3: HSN/SAC code (4–8 digits when given)
  hsnCode: z
    .string()
    .trim()
    .max(20)
    .refine((v) => v === '' || /^\d{4,8}$/.test(v), 'HSN/SAC code must be 4–8 digits')
    .optional()
    .default(''),
  unit: z.string().trim().min(1).max(30).optional().default('Pcs'),
  standardRate: z.number().min(0).optional().default(0),
  taxPercent: z
    .number()
    .refine((v) => [0, 5, 12, 18, 28].includes(v), 'GST rate must be one of 0, 5, 12, 18 or 28')
    .optional()
    .default(18),
  category: z.string().trim().max(100).optional().default('General'),
  stockQty: z.number().min(0).optional(),
  sku: z.string().trim().max(100).optional(),
  isActive: z.boolean().optional().default(true),
});

const productUpdateSchema = productCreateSchema.partial();

function productAuditSnapshot(p: any) {
  return {
    name: p.name,
    code: p.code,
    hsnCode: p.hsnCode || '',
    unit: p.unit || 'Pcs',
    standardRate: Number(p.standardRate ?? 0),
    taxPercent: Number(p.taxPercent ?? 18),
    isActive: Boolean(p.isActive),
  };
}

// GET /api/products
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { search, includeInactive } = req.query;
    const where: any = {};

    if (includeInactive !== 'true') {
      where.isActive = true;
    }

    if (search && typeof search === 'string' && search.trim()) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { code: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { sku: { contains: q, mode: 'insensitive' } },
        { hsnCode: { contains: q, mode: 'insensitive' } },
      ];
    }

    const products = await prisma.product.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: products.map(serializeProduct) });
  } catch (error) {
    next(error);
  }
});

// GET /api/products/:id
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const product = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!product) {
      res.status(404).json({ success: false, error: 'Product not found' });
      return;
    }
    res.json({ success: true, data: serializeProduct(product) });
  } catch (error) {
    next(error);
  }
});

// POST /api/products (Admin/TL only — Phase 6B step 3)
router.post('/', requireAdminOrTL, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = productCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message || 'Invalid product payload',
      });
      return;
    }

    const data = parsed.data;
    const code =
      data.code ||
      `PROD-${data.name.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || 'GEN'}-${Date.now().toString().slice(-4)}`;

    const existing = await prisma.product.findUnique({ where: { code } });
    if (existing) {
      res.status(400).json({ success: false, error: `Product code '${code}' already exists` });
      return;
    }

    const product = await prisma.product.create({
      data: {
        code,
        name: data.name,
        description: data.description,
        hsnCode: data.hsnCode,
        unit: data.unit,
        standardRate: data.standardRate,
        taxPercent: data.taxPercent,
        category: data.category,
        stockQty: data.stockQty,
        sku: data.sku,
        isActive: data.isActive,
      },
    });

    await recordAudit(prisma, {
      userId: req.user!.id,
      action: 'PRODUCT_CREATED',
      entityType: 'Product',
      entityId: product.id,
      summary: `Created product ${product.name}`,
      after: productAuditSnapshot(product),
      ip: getClientIp(req),
    });

    res.status(201).json({ success: true, data: serializeProduct(product) });
  } catch (error) {
    next(error);
  }
});

// PUT /api/products/:id (Admin/TL only)
router.put('/:id', requireAdminOrTL, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = productUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message || 'Invalid product update payload',
      });
      return;
    }

    const existing = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      res.status(404).json({ success: false, error: 'Product not found' });
      return;
    }

    // Only apply fields actually present (partial schema carries defaults)
    const updateData: Record<string, unknown> = {};
    for (const key of Object.keys(req.body || {})) {
      if (key in parsed.data) (updateData as any)[key] = (parsed.data as any)[key];
    }

    if (updateData.code && updateData.code !== existing.code) {
      const duplicate = await prisma.product.findUnique({ where: { code: updateData.code as string } });
      if (duplicate) {
        res.status(409).json({ success: false, error: `Product code '${updateData.code}' already exists` });
        return;
      }
    }

    const product = await prisma.product.update({
      where: { id: req.params.id },
      data: updateData,
    });

    await recordAudit(prisma, {
      userId: req.user!.id,
      action: 'PRODUCT_UPDATED',
      entityType: 'Product',
      entityId: product.id,
      summary: `Updated product ${product.name}`,
      before: productAuditSnapshot(existing),
      after: productAuditSnapshot(product),
      ip: getClientIp(req),
    });

    res.json({ success: true, data: serializeProduct(product) });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/products/:id/status (Admin/TL only)
router.patch('/:id/status', requireAdminOrTL, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const schema = z.object({ isActive: z.boolean() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: 'isActive boolean is required' });
      return;
    }

    const existing = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      res.status(404).json({ success: false, error: 'Product not found' });
      return;
    }

    const product = await prisma.product.update({
      where: { id: req.params.id },
      data: { isActive: parsed.data.isActive },
    });

    await recordAudit(prisma, {
      userId: req.user!.id,
      action: parsed.data.isActive ? 'PRODUCT_UPDATED' : 'PRODUCT_DEACTIVATED',
      entityType: 'Product',
      entityId: product.id,
      summary: `Product ${product.name} ${parsed.data.isActive ? 'activated' : 'deactivated'}`,
      before: productAuditSnapshot(existing),
      after: productAuditSnapshot(product),
      ip: getClientIp(req),
    });

    res.json({ success: true, data: serializeProduct(product) });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/products/:id (soft deactivate — Admin/TL only)
router.delete('/:id', requireAdminOrTL, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const existing = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      res.status(404).json({ success: false, error: 'Product not found' });
      return;
    }

    const product = await prisma.product.update({
      where: { id: req.params.id },
      data: { isActive: false },
    });

    await recordAudit(prisma, {
      userId: req.user!.id,
      action: 'PRODUCT_DEACTIVATED',
      entityType: 'Product',
      entityId: product.id,
      summary: `Deleted (deactivated) product ${product.name}`,
      before: productAuditSnapshot(existing),
      after: productAuditSnapshot(product),
      ip: getClientIp(req),
    });

    res.json({ success: true, message: 'Product deactivated', data: serializeProduct(product) });
  } catch (error) {
    next(error);
  }
});

export default router;
