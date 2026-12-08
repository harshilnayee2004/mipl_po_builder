import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db';
import { AuthRequest } from '../middleware/authMiddleware';
import { serializeProduct } from '../utils/poHelpers';

const router = Router();

const productCreateSchema = z.object({
  code: z.string().trim().min(1).max(60).optional(),
  name: z.string().trim().min(1, 'Product name is required').max(200),
  description: z.string().trim().max(1000).optional().default(''),
  unit: z.string().trim().min(1).max(30).optional().default('Pcs'),
  standardRate: z.number().min(0).optional().default(0),
  taxPercent: z.number().min(0).max(100).optional().default(18),
  category: z.string().trim().max(100).optional().default('General'),
  stockQty: z.number().min(0).optional(),
  sku: z.string().trim().max(100).optional(),
  isActive: z.boolean().optional().default(true),
});

const productUpdateSchema = productCreateSchema.partial();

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

// POST /api/products
router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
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
        unit: data.unit,
        standardRate: data.standardRate,
        taxPercent: data.taxPercent,
        category: data.category,
        stockQty: data.stockQty,
        sku: data.sku,
        isActive: data.isActive,
      },
    });

    res.status(201).json({ success: true, data: serializeProduct(product) });
  } catch (error) {
    next(error);
  }
});

// PUT /api/products/:id
router.put('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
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

    const product = await prisma.product.update({
      where: { id: req.params.id },
      data: parsed.data,
    });

    res.json({ success: true, data: serializeProduct(product) });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/products/:id/status
router.patch('/:id/status', async (req: AuthRequest, res: Response, next: NextFunction) => {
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

    res.json({ success: true, data: serializeProduct(product) });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/products/:id (soft delete)
router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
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

    res.json({ success: true, message: 'Product deactivated', data: serializeProduct(product) });
  } catch (error) {
    next(error);
  }
});

export default router;
