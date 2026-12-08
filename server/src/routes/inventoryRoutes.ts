import { Router, Response } from 'express';
import { prisma } from '../config/db';
import { protect, AuthRequest } from '../middleware/authMiddleware';
import { requireModuleAccess, requireProjectPermission } from '../middleware/permissionsMiddleware';
import { POInventorySyncService } from '../services/poInventorySync';

const router = Router();

router.use(protect);
router.use(requireModuleAccess('ims'));

// @route   GET /api/inventory/items
// @desc    List inventory items (filtered by projectId, general items, or search)
// @access  Private (IMS users)
router.get('/items', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { projectId, isGeneral, search, sourceType } = req.query;
    const userId = req.user!.id;
    const isAdmin = req.user!.isAdmin;

    const where: any = {};

    // Source Type Filter
    if (sourceType && typeof sourceType === 'string') {
      where.sourceType = sourceType.toUpperCase();
    }

    // Search Query Filter
    if (search && typeof search === 'string') {
      const q = search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { partNumber: { contains: q, mode: 'insensitive' } },
      ];
    }

    // Project & General Items Filtering
    if (isGeneral === 'true') {
      where.projectId = null;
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
      where.projectId = projectId;
    } else if (!isAdmin) {
      // Filter items to projects the user belongs to PLUS general items (null)
      const userMemberships = await prisma.projectMember.findMany({
        where: { userId },
        select: { projectId: true },
      });
      const allowedProjectIds = userMemberships.map((m) => m.projectId);

      where.OR = [
        { projectId: { in: allowedProjectIds } },
        { projectId: null },
      ];
    }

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

    res.json({ success: true, data: items });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error listing inventory items' });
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
router.post('/items', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, description, partNumber, quantity, unit, projectId, sourceType, sourceId } = req.body;

    if (!name) {
      res.status(400).json({ success: false, error: 'Item name is required' });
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

    const newItem = await prisma.inventoryItem.create({
      data: {
        name: name.trim(),
        description: description || '',
        partNumber: partNumber || '',
        quantity: quantity !== undefined ? Number(quantity) : 0,
        unit: unit || 'pcs',
        projectId: projectId || null,
        sourceType: sourceType ? String(sourceType).toUpperCase() : 'MANUAL',
        sourceId: sourceId || null,
        createdBy: req.user!.name || req.user!.email,
      },
      include: {
        project: { select: { id: true, name: true, code: true } },
      },
    });

    res.status(201).json({ success: true, data: newItem });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error creating inventory item' });
  }
});

// @route   PUT /api/inventory/items/:id
// @desc    Update an inventory item
// @access  Private (IMS Users with Editor or TL role on project)
router.put('/items/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = await prisma.inventoryItem.findUnique({ where: { id } });

    if (!existing) {
      res.status(404).json({ success: false, error: 'Inventory item not found' });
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

    const { name, description, partNumber, quantity, unit, projectId, sourceType, sourceId } = req.body;

    // If changing item's project to a specific project, verify EDITOR/TL permission on target project
    const nextProjectId = projectId !== undefined ? (projectId || null) : existing.projectId;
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
    if (quantity !== undefined) updateData.quantity = Number(quantity);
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

// @route   DELETE /api/inventory/items/:id
// @desc    Delete an inventory item
// @access  Private (IMS Users with Editor or TL role)
router.delete('/items/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const existing = await prisma.inventoryItem.findUnique({ where: { id } });

    if (!existing) {
      res.status(404).json({ success: false, error: 'Inventory item not found' });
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
router.post('/sync/po', requireProjectPermission('EDITOR'), async (req: AuthRequest, res: Response): Promise<void> => {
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
