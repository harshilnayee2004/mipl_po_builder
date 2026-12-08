import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db';
import { protect, AuthRequest } from '../middleware/authMiddleware';
import { requireAdmin, requireModuleAccess, requireProjectPermission } from '../middleware/permissionsMiddleware';
import { POInventorySyncService } from '../services/poInventorySync';
import { recordStockMovement, StockLedgerError } from '../services/stockLedgerService';
import { isItemLowStock, queryLowStockItems, sendDailyLowStockDigest } from '../services/lowStockService';
import { recordAudit, getClientIp } from '../services/auditService';

const router = Router();

router.use(protect);
// Phase 5 fix 5: there is deliberately NO router-level IMS module gate here.
// Reads are scoped per endpoint below (project members can read their own
// projects' items; general stock reads require admin or IMS access), while
// write endpoints carry requireModuleAccess('ims') explicitly. (The earlier
// comment claiming a router-level check enforced general-stock rules was
// inaccurate for reads.)
function hasGeneralStockAccess(req: AuthRequest): boolean {
  return !!req.user && (req.user.isAdmin || req.user.hasImsAccess);
}

// Phase 6A step 3: request-body validation schemas for item create/update.
// Numeric fields accept numbers or numeric strings (existing client behaviour);
// range checks below in the handlers remain authoritative.
const inventoryItemCreateSchema = z.object({
  name: z.string().trim().min(1, 'Item name is required').max(500),
  description: z.string().max(2000).optional(),
  partNumber: z.string().max(200).optional(),
  quantity: z.union([z.number(), z.string()]).optional(),
  minQty: z.union([z.number(), z.string(), z.null()]).optional(),
  unit: z.string().trim().max(60).optional(),
  projectId: z.string().trim().max(100).nullable().optional(),
  sourceType: z.string().trim().max(60).optional(),
  sourceId: z.string().trim().max(200).nullable().optional(),
});

const inventoryItemUpdateSchema = inventoryItemCreateSchema.partial();

// @route   GET /api/inventory/items
// @desc    List inventory items (filtered by projectId, general items, or search)
// @access  Private (IMS users)
router.get('/items', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { projectId, isGeneral, search, sourceType, category, lowStock } = req.query;
    const userId = req.user!.id;
    const isAdmin = req.user!.isAdmin;

    // Phase 5 step 4: every filter (search, sourceType/category) and the
    // access restriction are combined in a single Prisma AND, so a non-admin
    // search can only ever return items they may access (their projects +
    // general stock) — never items from other projects.
    const filterConditions: any[] = [];
    const accessConditions: any[] = [];

    // Source Type / Category Filter (inventory items are categorised by sourceType)
    if (sourceType && typeof sourceType === 'string' && sourceType !== 'ALL') {
      filterConditions.push({ sourceType: sourceType.toUpperCase() });
    }
    if (category && typeof category === 'string' && category !== 'ALL') {
      filterConditions.push({ sourceType: category.toUpperCase() });
    }

    // Search Query Filter
    if (search && typeof search === 'string' && search.trim()) {
      const q = search.trim();
      filterConditions.push({
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
          { partNumber: { contains: q, mode: 'insensitive' } },
        ],
      });
    }

    // Access filter (project scope) — always ANDed with the filters above
    if (isGeneral === 'true') {
      // Phase 5 fix 5: general-stock reads require admin or IMS access
      if (!hasGeneralStockAccess(req)) {
        res.status(403).json({ success: false, error: 'Access denied: IMS access is required for general stock' });
        return;
      }
      accessConditions.push({ projectId: null });
    } else if (projectId && typeof projectId === 'string') {
      // Validate project access for non-admin user
      if (!isAdmin) {
        const membership = await prisma.projectMember.findUnique({
          where: {
            projectId_userId: { projectId, userId },
          },
        });
        if (!membership) {
          res.status(403).json({ success: false, error: 'Access denied: You are not assigned to this project' });
          return;
        }
      }
      accessConditions.push({ projectId });
    } else if (!isAdmin) {
      // Filter items to projects the user belongs to PLUS general items (null)
      const userMemberships = await prisma.projectMember.findMany({
        where: { userId },
        select: { projectId: true },
      });
      const allowedProjectIds = userMemberships.map((m) => m.projectId);

      // Phase 5 fix 5: without admin/IMS access the general-stock portion is
      // excluded entirely — project members only see their own projects here.
      if (hasGeneralStockAccess(req)) {
        accessConditions.push({
          OR: [
            { projectId: { in: allowedProjectIds } },
            { projectId: null },
          ],
        });
      } else {
        accessConditions.push({ projectId: { in: allowedProjectIds } });
      }
    }

    const andConditions = [...filterConditions, ...accessConditions];
    const where = andConditions.length > 0 ? { AND: andConditions } : {};

    const items = await prisma.inventoryItem.findMany({
      where,
      include: {
        project: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    // Low-stock is applied to the already access+search-filtered list, so it
    // intersects with (never widens) the Prisma AND above.
    const filtered = lowStock === 'true' ? items.filter((item) => isItemLowStock(item)) : items;

    res.json({ success: true, data: filtered });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error listing inventory items' });
  }
});

// @route   GET /api/inventory/low-stock
// @desc    List inventory items at or below their configured minQty threshold
// @access  Private (IMS users)
router.get('/low-stock', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { projectId, isGeneral, search } = req.query;
    const userId = req.user!.id;
    const isAdmin = req.user!.isAdmin;

    // Phase 5 fix 5: general-stock low-stock reads require admin or IMS access
    if (isGeneral === 'true' && !hasGeneralStockAccess(req)) {
      res.status(403).json({ success: false, error: 'Access denied: IMS access is required for general stock' });
      return;
    }

    let allowedProjectIds: string[] | null = null;
    if (projectId && typeof projectId === 'string') {
      if (!isAdmin) {
        const membership = await prisma.projectMember.findUnique({
          where: {
            projectId_userId: { projectId, userId },
          },
        });
        if (!membership) {
          res.status(403).json({ success: false, error: 'Access denied: You are not assigned to this project' });
          return;
        }
      }
    } else if (!isAdmin && isGeneral !== 'true') {
      const memberships = await prisma.projectMember.findMany({
        where: { userId },
        select: { projectId: true },
      });
      allowedProjectIds = memberships.map((m) => m.projectId);
    }

    const lowStockItems = await queryLowStockItems({
      projectId: typeof projectId === 'string' ? projectId : null,
      isGeneral: isGeneral === 'true',
      allowedProjectIds,
      // Phase 5 fix 5: general stock is included only for admin/IMS users
      includeGeneral: hasGeneralStockAccess(req),
      // Phase 5 step 4: search is ANDed with the access scope inside the query
      search: typeof search === 'string' && search.trim() ? search.trim() : undefined,
    });

    res.json({ success: true, data: lowStockItems });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error fetching low-stock items' });
  }
});

// @route   POST /api/inventory/low-stock/notify
// @desc    Trigger low-stock digest email to admins and project TLs using locked server template
// @access  Private (Admin only)
router.post('/low-stock/notify', requireAdmin, async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const summary = await sendDailyLowStockDigest();
    res.json({ success: true, data: summary });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error sending low-stock digest' });
  }
});

// @route   GET /api/inventory/items/:id
// @desc    Get single inventory item
// @access  Private (IMS users)
router.get('/items/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const item = await prisma.inventoryItem.findUnique({
      where: { id },
      include: {
        project: { select: { id: true, name: true, code: true } },
      },
    });

    if (!item) {
      res.status(404).json({ success: false, error: 'Inventory item not found' });
      return;
    }

    // Phase 5 fix 5: reading a general-stock item requires admin or IMS access
    if (!item.projectId && !hasGeneralStockAccess(req)) {
      res.status(403).json({ success: false, error: 'Access denied: IMS access is required for general stock' });
      return;
    }

    // Check project permission if item belongs to a project
    if (item.projectId && !req.user!.isAdmin) {
      const membership = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: { projectId: item.projectId, userId: req.user!.id },
        },
      });
      if (!membership) {
        res.status(403).json({ success: false, error: 'Access denied: No permission for this item project' });
        return;
      }
    }

    res.json({ success: true, data: item });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error fetching inventory item' });
  }
});

// @route   POST /api/inventory/items
// @desc    Create a new inventory item
// @access  Private (IMS Users with Editor role on project if assigned)
router.post('/items', requireModuleAccess('ims'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const parsed = inventoryItemCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message || 'Item name is required',
      });
      return;
    }
    const { name, description, partNumber, quantity, minQty, unit, projectId, sourceType, sourceId } = parsed.data;

    // Phase 4 fix C: creating general stock (no project) requires admin or IMS access
    if (!projectId && !hasGeneralStockAccess(req)) {
      res.status(403).json({ success: false, error: 'Access denied: IMS access is required for general stock' });
      return;
    }

    // Validate project editor permission if assigned to a project
    if (projectId && !req.user!.isAdmin) {
      const membership = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: { projectId: String(projectId), userId: req.user!.id },
        },
      });

      if (!membership || (membership.role !== 'EDITOR' && membership.role !== 'TL')) {
        res.status(403).json({ success: false, error: 'Access denied: Editor or Team Leader permission required for this project' });
        return;
      }
    }

    const initialQty = quantity !== undefined ? Number(quantity) : 0;
    if (!Number.isFinite(initialQty) || initialQty < 0) {
      res.status(400).json({ success: false, error: 'Quantity cannot be negative' });
      return;
    }

    let parsedMinQty: number | null = null;
    if (minQty !== undefined && minQty !== null && minQty !== '') {
      parsedMinQty = Number(minQty);
      if (!Number.isFinite(parsedMinQty) || parsedMinQty < 0) {
        res.status(400).json({ success: false, error: 'Minimum threshold (minQty) cannot be negative' });
        return;
      }
    }

    const actorName = req.user!.name || req.user!.email;

    const newItem = await prisma.$transaction(async (tx) => {
      const created = await tx.inventoryItem.create({
        data: {
          name: name.trim(),
          description: description || '',
          partNumber: partNumber || '',
          quantity: 0,
          minQty: parsedMinQty,
          unit: unit || 'pcs',
          projectId: projectId || null,
          sourceType: sourceType ? String(sourceType).toUpperCase() : 'MANUAL',
          sourceId: sourceId || null,
          createdBy: actorName,
        },
        include: {
          project: { select: { id: true, name: true, code: true } },
        },
      });

      if (initialQty > 0) {
        const moved = await recordStockMovement(tx, {
          inventoryItemId: created.id,
          type: 'IN',
          qty: initialQty,
          reason: 'Initial stock on item creation',
          userId: req.user!.id,
          updatedByName: actorName,
        });
        return moved.item;
      }

      return created;
    });

    res.status(201).json({ success: true, data: newItem });
  } catch (error: any) {
    if (error instanceof StockLedgerError) {
      res.status(error.statusCode).json({ success: false, error: error.message });
      return;
    }
    res.status(500).json({ success: false, error: error.message || 'Error creating inventory item' });
  }
});

// @route   PUT /api/inventory/items/:id
// @desc    Update an inventory item
// @access  Private (IMS Users with Editor or TL role on project)
router.put('/items/:id', requireModuleAccess('ims'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = await prisma.inventoryItem.findUnique({ where: { id } });

    if (!existing) {
      res.status(404).json({ success: false, error: 'Inventory item not found' });
      return;
    }

    // Phase 4 fix C: updating general stock requires admin or IMS access
    if (!existing.projectId && !hasGeneralStockAccess(req)) {
      res.status(403).json({ success: false, error: 'Access denied: IMS access is required for general stock' });
      return;
    }

    // Check project permission if existing item belongs to a project
    if (existing.projectId && !req.user!.isAdmin) {
      const membership = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: { projectId: existing.projectId, userId: req.user!.id },
        },
      });

      if (!membership || (membership.role !== 'EDITOR' && membership.role !== 'TL')) {
        res.status(403).json({ success: false, error: 'Access denied: Editor or Team Leader permission required to update item' });
        return;
      }
    }

    const parsedUpdate = inventoryItemUpdateSchema.safeParse(req.body);
    if (!parsedUpdate.success) {
      res.status(400).json({
        success: false,
        error: parsedUpdate.error.issues[0]?.message || 'Invalid inventory item payload',
      });
      return;
    }
    const { name, description, partNumber, quantity, minQty, unit, projectId, sourceType, sourceId } = parsedUpdate.data;

    // Enforce ledger rule: Item quantity can ONLY change through StockMovement
    if (quantity !== undefined && Number(quantity) !== Number(existing.quantity)) {
      res.status(400).json({
        success: false,
        error: 'Quantity cannot be edited directly; use stock adjustment or movement with a reason',
      });
      return;
    }

    // If changing item's project to a specific project, verify EDITOR/TL permission on target project
    const nextProjectId = projectId !== undefined ? (projectId || null) : existing.projectId;
    // Phase 4 fix C: moving an item into general stock likewise requires admin or IMS access
    if (!nextProjectId && !hasGeneralStockAccess(req)) {
      res.status(403).json({ success: false, error: 'Access denied: IMS access is required for general stock' });
      return;
    }
    if (nextProjectId && nextProjectId !== existing.projectId && !req.user!.isAdmin) {
      const targetMembership = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: { projectId: String(nextProjectId), userId: req.user!.id },
        },
      });

      if (!targetMembership || (targetMembership.role !== 'EDITOR' && targetMembership.role !== 'TL')) {
        res.status(403).json({ success: false, error: 'Access denied: Editor or Team Leader permission required for target project' });
        return;
      }
    }

    const updateData: any = {
      updatedBy: req.user!.name || req.user!.email,
    };

    if (name) updateData.name = name.trim();
    if (description !== undefined) updateData.description = description;
    if (partNumber !== undefined) updateData.partNumber = partNumber;
    if (minQty !== undefined) {
      if (minQty === null || minQty === '') {
        updateData.minQty = null;
      } else {
        const parsedMinQty = Number(minQty);
        if (!Number.isFinite(parsedMinQty) || parsedMinQty < 0) {
          res.status(400).json({ success: false, error: 'Minimum threshold (minQty) cannot be negative' });
          return;
        }
        updateData.minQty = parsedMinQty;
      }
    }
    if (unit) updateData.unit = unit;
    if (projectId !== undefined) updateData.projectId = projectId || null;
    if (sourceType) updateData.sourceType = String(sourceType).toUpperCase();
    if (sourceId !== undefined) updateData.sourceId = sourceId;

    const updatedItem = await prisma.inventoryItem.update({
      where: { id },
      data: updateData,
      include: {
        project: { select: { id: true, name: true, code: true } },
      },
    });

    res.json({ success: true, data: updatedItem });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error updating inventory item' });
  }
});

// @route   GET /api/inventory/items/:id/movements
// @desc    List stock movement ledger entries for an inventory item
// @access  Private (IMS users with project read access or general stock)
router.get('/items/:id/movements', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const item = await prisma.inventoryItem.findUnique({ where: { id } });

    if (!item) {
      res.status(404).json({ success: false, error: 'Inventory item not found' });
      return;
    }

    // Phase 4 fix C: movement history for general stock requires admin or IMS access.
    // (For project items the membership check below still applies.)
    if (!item.projectId && !hasGeneralStockAccess(req)) {
      res.status(403).json({ success: false, error: 'Access denied: IMS access is required for general stock' });
      return;
    }

    if (item.projectId && !req.user!.isAdmin) {
      const membership = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: { projectId: item.projectId, userId: req.user!.id },
        },
      });
      if (!membership) {
        res.status(403).json({ success: false, error: 'Access denied: No permission for this item project' });
        return;
      }
    }

    const movements = await prisma.stockMovement.findMany({
      where: { inventoryItemId: id },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: movements });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error fetching stock movements' });
  }
});

const movementSchema = z.object({
  type: z.enum(['IN', 'OUT', 'ADJUST']).optional().default('ADJUST'),
  qty: z.coerce.number().refine((v) => Number.isFinite(v), 'Quantity must be a valid number'),
  reason: z.string().trim().min(1, 'Reason is required for stock movement').max(500),
});

async function handleRecordItemMovement(req: AuthRequest, res: Response, forcedType?: 'ADJUST') {
  try {
    const { id } = req.params;
    const body = forcedType ? { ...req.body, type: forcedType } : req.body;
    const parsed = movementSchema.safeParse(body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message || 'Invalid stock movement payload',
      });
      return;
    }

    const existing = await prisma.inventoryItem.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, error: 'Inventory item not found' });
      return;
    }

    // Check EDITOR/TL permission on item's project (or IMS access for general stock)
    // Phase 4 fix C: general-stock movements/adjusts require admin or IMS access.
    if (!existing.projectId && !hasGeneralStockAccess(req)) {
      res.status(403).json({
        success: false,
        error: 'Access denied: IMS access is required to adjust general stock',
      });
      return;
    }

    if (existing.projectId && !req.user!.isAdmin) {
      const membership = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: { projectId: existing.projectId, userId: req.user!.id },
        },
      });

      if (!membership || (membership.role !== 'EDITOR' && membership.role !== 'TL')) {
        res.status(403).json({
          success: false,
          error: 'Access denied: Editor or Team Leader permission required to adjust stock',
        });
        return;
      }
    }

    const { type, qty, reason } = parsed.data;
    const actorName = req.user!.name || req.user!.email;

    const result = await prisma.$transaction(async (tx) => {
      const movementResult = await recordStockMovement(tx, {
        inventoryItemId: existing.id,
        type,
        qty,
        reason,
        userId: req.user!.id,
        updatedByName: actorName,
      });

      // Phase 6A step 4: audit manual stock adjustments (only ADJUST)
      if (type === 'ADJUST') {
        await recordAudit(tx, {
          userId: req.user!.id,
          action: 'STOCK_ADJUSTED',
          entityType: 'InventoryItem',
          entityId: existing.id,
          summary: `Adjusted stock for "${existing.name}" by ${qty} (${reason})`,
          before: { name: existing.name, quantity: Number(existing.quantity) },
          after: {
            name: movementResult.item.name,
            quantity: Number(movementResult.item.quantity),
            qty,
            reason,
            movementId: movementResult.movement.id,
          },
          ip: getClientIp(req),
        });
      }

      return movementResult;
    });

    res.status(201).json({ success: true, data: result });
  } catch (error: any) {
    if (error instanceof StockLedgerError) {
      res.status(error.statusCode).json({ success: false, error: error.message });
      return;
    }
    res.status(500).json({ success: false, error: error.message || 'Error recording stock movement' });
  }
}

// @route   POST /api/inventory/items/:id/movements
// @desc    Record a manual stock movement (IN / OUT / ADJUST)
// @access  Private (Project Editor/TL or Admin, or IMS access for general stock)
router.post('/items/:id/movements', requireModuleAccess('ims'), (req: AuthRequest, res: Response) => {
  handleRecordItemMovement(req, res);
});

// @route   POST /api/inventory/items/:id/adjust
// @desc    Record a manual stock ADJUST movement with required reason
// @access  Private (Project Editor/TL or Admin, or IMS access for general stock)
router.post('/items/:id/adjust', requireModuleAccess('ims'), (req: AuthRequest, res: Response) => {
  handleRecordItemMovement(req, res, 'ADJUST');
});

// @route   DELETE /api/inventory/items/:id
// @desc    Delete an inventory item
// @access  Private (IMS Users with Editor or TL role)
router.delete('/items/:id', requireModuleAccess('ims'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = await prisma.inventoryItem.findUnique({ where: { id } });

    if (!existing) {
      res.status(404).json({ success: false, error: 'Inventory item not found' });
      return;
    }

    // Phase 4 fix C: deleting general stock requires admin or IMS access
    if (!existing.projectId && !hasGeneralStockAccess(req)) {
      res.status(403).json({ success: false, error: 'Access denied: IMS access is required for general stock' });
      return;
    }

    // Check project permission if item belongs to a project
    if (existing.projectId && !req.user!.isAdmin) {
      const membership = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: { projectId: existing.projectId, userId: req.user!.id },
        },
      });

      if (!membership || (membership.role !== 'EDITOR' && membership.role !== 'TL')) {
        res.status(403).json({ success: false, error: 'Access denied: Editor or Team Leader permission required to delete item' });
        return;
      }
    }


    await prisma.inventoryItem.delete({ where: { id } });
    res.json({ success: true, message: 'Inventory item deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error deleting inventory item' });
  }
});

// @route   POST /api/inventory/sync/po
// @desc    Synchronize PO items into Inventory Management items
// @access  Private (Project Editor/TL or Admin)
router.post('/sync/po', requireModuleAccess('ims'), requireProjectPermission('EDITOR'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { projectId, items } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ success: false, error: 'items array is required for PO synchronization' });
      return;
    }

    const syncedItems = await POInventorySyncService.syncPOItemsToInventory({
      projectId,
      items,
      createdBy: req.user!.name || req.user!.email,
      createdById: req.user!.id,
    });

    res.status(200).json({
      success: true,
      message: `Successfully synchronized ${syncedItems.length} item(s) from PO`,
      data: syncedItems,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error syncing PO items to inventory' });
  }
});

export default router;
