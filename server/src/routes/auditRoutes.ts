import { Router, Response, NextFunction } from 'express';
import { prisma } from '../config/db';
import { AuthRequest } from '../middleware/authMiddleware';
import { requireAdmin } from '../middleware/permissionsMiddleware';

const router = Router();

// Phase 6A step 4: admin-only, read-only audit log listing with filters
// (user, action, date range) and pagination.
router.get('/', requireAdmin, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { userId, action, entityType, dateFrom, dateTo, page: pageParam, limit: limitParam } = req.query;

    const page = Math.max(1, parseInt(String(pageParam || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(limitParam || '25'), 10) || 25));

    const where: any = {};

    if (userId && typeof userId === 'string' && userId.trim()) {
      where.userId = userId.trim();
    }
    if (action && typeof action === 'string' && action.trim()) {
      where.action = action.trim();
    }
    if (entityType && typeof entityType === 'string' && entityType.trim()) {
      where.entityType = entityType.trim();
    }

    const createdAt: any = {};
    if (dateFrom && typeof dateFrom === 'string' && dateFrom.trim()) {
      const from = new Date(dateFrom.trim());
      if (!Number.isNaN(from.getTime())) createdAt.gte = from;
    }
    if (dateTo && typeof dateTo === 'string' && dateTo.trim()) {
      const trimmed = dateTo.trim();
      const to = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
        ? new Date(`${trimmed}T23:59:59.999`)
        : new Date(trimmed);
      if (!Number.isNaN(to.getTime())) createdAt.lte = to;
    }
    if (Object.keys(createdAt).length > 0) {
      where.createdAt = createdAt;
    }

    const [total, rows] = await prisma.$transaction([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    res.json({
      success: true,
      data: rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
