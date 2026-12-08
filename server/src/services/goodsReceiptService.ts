import { prisma } from '../config/db';
import { getIndianFiscalYear } from './poNumberService';
import { recordStockMovement, StockLedgerError } from './stockLedgerService';
import { recordAudit } from './auditService';

export interface GoodsReceiptLineInput {
  poItemId: string;
  qtyReceived: number;
}

export interface CreateGoodsReceiptInput {
  poId: string;
  receivedDate?: string;
  notes?: string | null;
  lines: GoodsReceiptLineInput[];
  ip?: string | null;
  actor: {
    id: string;
    name: string;
    email: string;
    isAdmin: boolean;
    hasImsAccess: boolean;
  };
}

async function generateGrnNumber(tx: any): Promise<string> {
  const fy = getIndianFiscalYear(new Date());
  for (let i = 0; i < 10; i++) {
    const suffix = `${Date.now().toString().slice(-5)}${Math.floor(Math.random() * 90 + 10)}`;
    const candidate = `GRN/${fy}/${suffix}`;
    const existing = await tx.goodsReceipt.findUnique({ where: { grnNumber: candidate } });
    if (!existing) return candidate;
  }
  return `GRN/${fy}/${Date.now()}`;
}

export async function createGoodsReceiptForPO(input: CreateGoodsReceiptInput) {
  const { poId, lines, actor, notes } = input;
  const receivedDate = (input.receivedDate || '').trim() || new Date().toISOString().split('T')[0];
  const actorName = actor.name || actor.email;

  if (!Array.isArray(lines) || lines.length === 0) {
    throw new StockLedgerError(400, 'At least one PO line with received quantity > 0 is required');
  }

  const seenLineIds = new Set<string>();
  for (const line of lines) {
    if (!line.poItemId || typeof line.poItemId !== 'string') {
      throw new StockLedgerError(400, 'Each receipt line must specify a valid poItemId');
    }
    if (seenLineIds.has(line.poItemId)) {
      throw new StockLedgerError(400, 'Duplicate PO line item in single receipt request');
    }
    seenLineIds.add(line.poItemId);

    const qty = Number(line.qtyReceived);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new StockLedgerError(400, 'Received quantity must be greater than zero');
    }
  }

  return prisma.$transaction(async (tx) => {
    // Row-lock the PurchaseOrder so concurrent GRNs cannot race past ordered quantity
    const lockedPoRows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "purchase_orders" WHERE "id" = ${poId} FOR UPDATE
    `;
    if (!lockedPoRows[0]) {
      throw new StockLedgerError(404, 'Purchase Order not found');
    }

    const po = await tx.purchaseOrder.findFirst({
      where: { id: poId, isDeleted: false },
      include: {
        items: { orderBy: { srNo: 'asc' } },
        goodsReceipts: {
          include: { lines: true },
        },
      },
    });

    if (!po) {
      throw new StockLedgerError(404, 'Purchase Order not found');
    }

    if (po.status === 'Draft' || po.status === 'Cancelled' || po.poNumber.startsWith('TMP/PO/')) {
      throw new StockLedgerError(
        400,
        'Goods can only be received against a finalised (non-Draft, non-Cancelled) Purchase Order'
      );
    }

    // RBAC: EDITOR/TL on the PO's project (or admin); general stock requires IMS access
    if (!actor.isAdmin) {
      if (po.projectId) {
        const membership = await tx.projectMember.findUnique({
          where: {
            projectId_userId: { projectId: po.projectId, userId: actor.id },
          },
        });
        if (!membership || (membership.role !== 'EDITOR' && membership.role !== 'TL')) {
          throw new StockLedgerError(
            403,
            'Access denied: Editor or Team Leader role on the PO project is required to receive goods'
          );
        }
      } else if (!actor.hasImsAccess) {
        throw new StockLedgerError(
          403,
          'Access denied: IMS access is required to receive goods into general stock'
        );
      }
    }

    const poItemMap = new Map(po.items.map((item) => [item.id, item]));
    const alreadyReceivedByLine = new Map<string, number>();

    for (const grn of po.goodsReceipts) {
      for (const rl of grn.lines) {
        const prev = alreadyReceivedByLine.get(rl.poItemId) || 0;
        alreadyReceivedByLine.set(rl.poItemId, Number((prev + Number(rl.qtyReceived)).toFixed(3)));
      }
    }

    // Validate requested lines against remaining quantities
    const validatedLines: Array<{
      poItem: (typeof po.items)[number];
      qtyReceived: number;
    }> = [];

    for (const reqLine of lines) {
      const poItem = poItemMap.get(reqLine.poItemId);
      if (!poItem) {
        throw new StockLedgerError(400, `PO line item ${reqLine.poItemId} does not belong to this PO`);
      }

      const ordered = Number(poItem.qty);
      const alreadyReceived = alreadyReceivedByLine.get(poItem.id) || 0;
      const remaining = Number((ordered - alreadyReceived).toFixed(3));
      const qtyReceived = Number(Number(reqLine.qtyReceived).toFixed(3));

      if (qtyReceived > remaining + 0.0005) {
        throw new StockLedgerError(
          400,
          `Cannot receive ${qtyReceived} for "${poItem.description}": only ${Math.max(0, remaining)} remaining of ${ordered} ordered`
        );
      }

      validatedLines.push({ poItem, qtyReceived });
    }

    const grnNumber = await generateGrnNumber(tx);
    const grn = await tx.goodsReceipt.create({
      data: {
        grnNumber,
        poId: po.id,
        receivedDate,
        notes: notes?.trim() || null,
        receivedById: actor.id,
        receivedBy: actorName,
      },
    });

    const createdLines: any[] = [];
    const targetProjectId = po.projectId || null;

    for (const { poItem, qtyReceived } of validatedLines) {
      // Link or create one InventoryItem PER PO LINE (sourceType = 'PO', sourceId = POItem.id)
      let invItem = await tx.inventoryItem.findFirst({
        where: {
          sourceType: 'PO',
          sourceId: poItem.id,
          projectId: targetProjectId,
        },
      });

      if (!invItem) {
        invItem = await tx.inventoryItem.create({
          data: {
            name: poItem.description.trim() || `PO Line ${poItem.srNo}`,
            description: `Received from PO #${po.poNumber} (Line ${poItem.srNo})`,
            partNumber: '',
            quantity: 0,
            unit: poItem.unit || 'pcs',
            projectId: targetProjectId,
            sourceType: 'PO',
            sourceId: poItem.id,
            createdBy: actorName,
          },
        });
      }

      const { item: updatedInvItem, movement } = await recordStockMovement(tx, {
        inventoryItemId: invItem.id,
        type: 'IN',
        qty: qtyReceived,
        reason: `Goods Received (${grnNumber}) from PO #${po.poNumber}`,
        userId: actor.id,
        updatedByName: actorName,
        poId: po.id,
        poItemId: poItem.id,
        grnId: grn.id,
      });

      const receiptLine = await tx.goodsReceiptLine.create({
        data: {
          grnId: grn.id,
          poItemId: poItem.id,
          inventoryItemId: updatedInvItem.id,
          qtyReceived,
        },
        include: {
          poItem: true,
          inventoryItem: {
            include: {
              project: { select: { id: true, name: true, code: true } },
            },
          },
        },
      });

      createdLines.push({ ...receiptLine, movementId: movement.id });

      // Accumulate into map to determine final PO status
      const prev = alreadyReceivedByLine.get(poItem.id) || 0;
      alreadyReceivedByLine.set(poItem.id, Number((prev + qtyReceived).toFixed(3)));
    }

    // Recompute PO receipt completeness across all PO lines
    let allLinesFullyReceived = po.items.length > 0;
    let anyLineReceived = false;

    for (const item of po.items) {
      const totalRec = alreadyReceivedByLine.get(item.id) || 0;
      const ordered = Number(item.qty);
      if (totalRec > 0) anyLineReceived = true;
      if (totalRec + 0.0005 < ordered) {
        allLinesFullyReceived = false;
      }
    }

    const nextStatus = allLinesFullyReceived
      ? 'Received'
      : anyLineReceived
        ? 'Partially Received'
        : po.status;

    const updatedPo = await tx.purchaseOrder.update({
      where: { id: po.id },
      data: { status: nextStatus },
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
        actorId: actor.id,
        actorName,
        action: nextStatus,
        details: `Recorded ${grnNumber} (${validatedLines.length} line${validatedLines.length === 1 ? '' : 's'}) -> status ${nextStatus}`,
      },
    });

    // Phase 6A step 4: audit the goods receipt in the same transaction
    await recordAudit(tx, {
      userId: actor.id,
      action: 'GOODS_RECEIVED',
      entityType: 'GoodsReceipt',
      entityId: grn.id,
      summary: `Recorded ${grnNumber} against PO ${po.poNumber} (${validatedLines.length} line${validatedLines.length === 1 ? '' : 's'})`,
      after: {
        grnNumber,
        poId: po.id,
        poNumber: po.poNumber,
        receivedDate,
        poStatus: nextStatus,
        lines: validatedLines.map((l) => ({
          poItemId: l.poItem.id,
          qtyReceived: l.qtyReceived,
        })),
      },
      ip: input.ip ?? null,
    });

    return {
      grn: {
        ...grn,
        lines: createdLines,
      },
      purchaseOrder: updatedPo,
    };
  });
}
