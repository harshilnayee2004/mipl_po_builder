import { Prisma } from '../../prisma/client';

export type StockMovementType = 'IN' | 'OUT' | 'ADJUST';

export class StockLedgerError extends Error {
  public readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.name = 'StockLedgerError';
  }
}

export interface RecordStockMovementInput {
  inventoryItemId: string;
  type: StockMovementType;
  qty: number;
  reason: string;
  userId: string;
  updatedByName?: string;
  poId?: string | null;
  poItemId?: string | null;
  grnId?: string | null;
}

/**
 * Atomically records a StockMovement and updates InventoryItem.quantity
 * inside a Prisma transaction using FOR UPDATE row locking.
 * Rejects any movement that would drop stock below zero (HTTP 400).
 */
export async function recordStockMovement(
  tx: Prisma.TransactionClient,
  input: RecordStockMovementInput
) {
  const reason = (input.reason || '').trim();
  if (!reason) {
    throw new StockLedgerError(400, 'A reason is required for every stock movement');
  }

  const rawQty = Number(input.qty);
  if (!Number.isFinite(rawQty)) {
    throw new StockLedgerError(400, 'Movement quantity must be a valid number');
  }

  let delta: number;
  if (input.type === 'IN') {
    if (rawQty <= 0) {
      throw new StockLedgerError(400, 'IN movement quantity must be greater than zero');
    }
    delta = rawQty;
  } else if (input.type === 'OUT') {
    if (rawQty <= 0) {
      throw new StockLedgerError(400, 'OUT movement quantity must be greater than zero');
    }
    delta = -rawQty;
  } else if (input.type === 'ADJUST') {
    if (rawQty === 0) {
      throw new StockLedgerError(400, 'ADJUST movement quantity delta cannot be zero');
    }
    delta = rawQty;
  } else {
    throw new StockLedgerError(400, `Unsupported stock movement type: ${String(input.type)}`);
  }

  const lockedRows = await tx.$queryRaw<Array<{ id: string; quantity: number }>>`
    SELECT "id", "quantity"
    FROM "inventory_items"
    WHERE "id" = ${input.inventoryItemId}
    FOR UPDATE
  `;

  const targetRow = lockedRows[0];
  if (!targetRow) {
    throw new StockLedgerError(404, 'Inventory item not found');
  }

  const currentQty = Number(targetRow.quantity) || 0;
  const nextQty = Number((currentQty + delta).toFixed(4));

  if (nextQty < 0) {
    throw new StockLedgerError(
      400,
      `Insufficient stock: current quantity is ${currentQty}, cannot apply change of ${delta}`
    );
  }

  const movement = await tx.stockMovement.create({
    data: {
      type: input.type,
      qty: Number(rawQty.toFixed(4)),
      reason,
      userId: input.userId,
      inventoryItemId: input.inventoryItemId,
      poId: input.poId ?? null,
      poItemId: input.poItemId ?? null,
      grnId: input.grnId ?? null,
    },
    include: {
      user: { select: { id: true, name: true, email: true } },
    },
  });

  const item = await tx.inventoryItem.update({
    where: { id: input.inventoryItemId },
    data: {
      quantity: nextQty,
      ...(input.updatedByName ? { updatedBy: input.updatedByName } : {}),
    },
    include: {
      project: { select: { id: true, name: true, code: true } },
    },
  });

  return { movement, item };
}
