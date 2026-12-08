import { prisma } from '../config/db';
import { InventoryItem } from '../../prisma/client';
import { recordStockMovement } from './stockLedgerService';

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
  createdById: string;
}

/**
 * Deprecated legacy service to synchronize Purchase Order items into Inventory Management items.
 * Preserved for backwards compatibility while routing all stock changes through StockMovement.
 */
export class POInventorySyncService {
  /**
   * Import/Sync items from a PO into the Inventory System
   */
  static async syncPOItemsToInventory(payload: POSyncPayload): Promise<InventoryItem[]> {
    const { projectId, items, createdBy, createdById } = payload;

    return prisma.$transaction(async (tx) => {
      const createdItems: InventoryItem[] = [];

      for (let idx = 0; idx < items.length; idx++) {
        const item = items[idx];
        // Avoid multi-line collapse when poLineItemId is omitted by using a deterministic per-line fallback key
        const sourceId = item.poLineItemId || `${item.poId}-line-${idx + 1}`;
        const itemName = item.description.trim() || 'PO Synced Item';
        const targetQty = Number(item.qty) || 0;

        const existing = await tx.inventoryItem.findFirst({
          where: {
            sourceType: 'PO',
            sourceId,
            projectId: projectId || null,
          },
        });

        if (existing) {
          let currentItem = await tx.inventoryItem.update({
            where: { id: existing.id },
            data: {
              name: itemName,
              partNumber: item.partNumber || existing.partNumber,
              unit: item.unit || existing.unit,
              updatedBy: createdBy,
            },
          });

          const delta = Number((targetQty - Number(existing.quantity)).toFixed(4));
          if (delta !== 0) {
            const moved = await recordStockMovement(tx, {
              inventoryItemId: existing.id,
              type: 'ADJUST',
              qty: delta,
              reason: item.poNumber
                ? `Legacy PO sync update from PO #${item.poNumber}`
                : 'Legacy PO sync quantity update',
              userId: createdById,
              updatedByName: createdBy,
              poId: item.poId,
              poItemId: item.poLineItemId ?? null,
            });
            currentItem = moved.item;
          }
          createdItems.push(currentItem);
        } else {
          const newItem = await tx.inventoryItem.create({
            data: {
              name: itemName,
              description: item.poNumber ? `Synced from PO #${item.poNumber}` : 'Synced from Purchase Order',
              partNumber: item.partNumber || '',
              quantity: 0,
              unit: item.unit || 'pcs',
              projectId: projectId || null,
              sourceType: 'PO',
              sourceId,
              createdBy,
            },
          });

          if (targetQty > 0) {
            const moved = await recordStockMovement(tx, {
              inventoryItemId: newItem.id,
              type: 'IN',
              qty: targetQty,
              reason: item.poNumber
                ? `Legacy PO sync import from PO #${item.poNumber}`
                : 'Legacy PO sync initial import',
              userId: createdById,
              updatedByName: createdBy,
              poId: item.poId,
              poItemId: item.poLineItemId ?? null,
            });
            createdItems.push(moved.item);
          } else {
            createdItems.push(newItem);
          }
        }
      }

      return createdItems;
    });
  }
}
