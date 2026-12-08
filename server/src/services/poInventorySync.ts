import { prisma } from '../config/db';
import { InventoryItem } from '../../prisma/client';

export interface POSyncItemInput {
  description: string;
  partNumber?: string;
  qty: number;
  unit: string;
  poId: string;
  poNumber?: string;
  poLineItemId?: string;
}

export interface POSyncPayload {
  projectId?: string | null;
  items: POSyncItemInput[];
  createdBy: string;
}

/**
 * Service to synchronize Purchase Order items into Inventory Management items.
 * Cleanly bridges PO Builder domain and Inventory Management domain.
 */
export class POInventorySyncService {
  /**
   * Import/Sync items from a PO into the Inventory System
   */
  static async syncPOItemsToInventory(payload: POSyncPayload): Promise<InventoryItem[]> {
    const { projectId, items, createdBy } = payload;

    const createdItems: InventoryItem[] = [];

    for (const item of items) {
      const sourceId = item.poLineItemId || item.poId;
      const itemName = item.description.trim() || 'PO Synced Item';

      // Avoid creating duplicate inventory record if exact PO source item was already synced to project
      const existing = await prisma.inventoryItem.findFirst({
        where: {
          sourceType: 'PO',
          sourceId,
          projectId: projectId || null,
        },
      });

      if (existing) {
        // Update quantity & metadata
        const updated = await prisma.inventoryItem.update({
          where: { id: existing.id },
          data: {
            name: itemName,
            partNumber: item.partNumber || existing.partNumber,
            quantity: item.qty,
            unit: item.unit || existing.unit,
            updatedBy: createdBy,
          },
        });
        createdItems.push(updated);
      } else {
        // Create new inventory item with PO source
        const newItem = await prisma.inventoryItem.create({
          data: {
            name: itemName,
            description: item.poNumber ? `Synced from PO #${item.poNumber}` : 'Synced from Purchase Order',
            partNumber: item.partNumber || '',
            quantity: Number(item.qty) || 1,
            unit: item.unit || 'pcs',
            projectId: projectId || null,
            sourceType: 'PO',
            sourceId,
            createdBy,
          },
        });
        createdItems.push(newItem);
      }
    }

    return createdItems;
  }
}
