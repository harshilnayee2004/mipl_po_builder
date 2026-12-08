import { Prisma } from '../../prisma/client';
import { getIndianFiscalYear, PO_NUMBER_CONFIG } from '../services/poNumberService';

export interface POItemInput {
  productId?: string | null;
  srNo?: number;
  description: string;
  qty: number;
  unit?: string;
  rate: number;
  discountPercent?: number;
  taxPercent?: number;
}

export function calculatePOFinancials(items: POItemInput[], taxRate = 18) {
  const normalizedItems = items.map((item, idx) => {
    const qty = Number(item.qty) || 0;
    const rate = Number(item.rate) || 0;
    const discountPercent = Number(item.discountPercent ?? 0) || 0;
    const taxPercent = Number(item.taxPercent ?? taxRate) || taxRate;
    const gross = qty * rate;
    const lineTotal = Number((gross * (1 - discountPercent / 100)).toFixed(2));
    return {
      productId: item.productId || null,
      srNo: item.srNo ?? idx + 1,
      description: item.description.trim(),
      qty,
      unit: (item.unit || 'Pcs').trim(),
      rate,
      discountPercent,
      taxPercent,
      total: lineTotal,
    };
  });

  const subtotal = Number(
    normalizedItems.reduce((sum, item) => sum + item.total, 0).toFixed(2)
  );
  const effectiveTaxRate = Number(taxRate) || 0;
  const taxAmount = Math.round(subtotal * (effectiveTaxRate / 100));
  const rawGrandTotal = subtotal + taxAmount;
  const grandTotal = Math.round(rawGrandTotal);
  const roundOff = Number((grandTotal - rawGrandTotal).toFixed(2));

  return {
    items: normalizedItems,
    subtotal,
    taxRate: effectiveTaxRate,
    taxAmount,
    roundOff,
    grandTotal,
  };
}

export async function recalculateVendorTotals(
  tx: Prisma.TransactionClient,
  vendorId: string | null | undefined
) {
  if (!vendorId) return;
  const vendor = await tx.vendor.findUnique({ where: { id: vendorId } });
  if (!vendor) return;

  const agg = await tx.purchaseOrder.aggregate({
    where: {
      vendorId,
      isDeleted: false,
      status: { not: 'Cancelled' },
    },
    _count: { id: true },
    _sum: { grandTotal: true },
  });

  await tx.vendor.update({
    where: { id: vendorId },
    data: {
      totalOrders: agg._count.id,
      totalSpent: agg._sum.grandTotal ?? 0,
    },
  });
}

export async function generateTempPoNumber(tx: Prisma.TransactionClient): Promise<string> {
  const fy = getIndianFiscalYear();
  for (let i = 0; i < 10; i++) {
    const suffix = `${Date.now().toString().slice(-5)}${Math.floor(Math.random() * 90 + 10)}`;
    const candidate = `${PO_NUMBER_CONFIG.tempPrefix}/${fy}/${suffix}`;
    const exists = await tx.purchaseOrder.findUnique({ where: { poNumber: candidate } });
    if (!exists) return candidate;
  }
  return `${PO_NUMBER_CONFIG.tempPrefix}/${fy}/${Date.now()}`;
}

export function serializeVendor(v: any) {
  return {
    ...v,
    totalSpent: Number(v.totalSpent ?? 0),
  };
}

export function serializeProduct(p: any) {
  return {
    ...p,
    standardRate: Number(p.standardRate ?? 0),
    taxPercent: Number(p.taxPercent ?? 18),
    stockQty: p.stockQty !== null && p.stockQty !== undefined ? Number(p.stockQty) : undefined,
  };
}

export function serializePurchaseOrder(po: any) {
  const receivedByLineId = new Map<string, number>();
  const serializedReceipts = Array.isArray(po.goodsReceipts)
    ? po.goodsReceipts.map((grn: any) => {
        const lines = Array.isArray(grn.lines)
          ? grn.lines.map((line: any) => {
              const qtyRec = Number(line.qtyReceived ?? 0);
              receivedByLineId.set(
                line.poItemId,
                Number(((receivedByLineId.get(line.poItemId) || 0) + qtyRec).toFixed(3))
              );
              return {
                id: line.id,
                grnId: line.grnId,
                poItemId: line.poItemId,
                inventoryItemId: line.inventoryItemId,
                qtyReceived: qtyRec,
                createdAt:
                  line.createdAt instanceof Date ? line.createdAt.toISOString() : line.createdAt,
              };
            })
          : [];
        return {
          id: grn.id,
          grnNumber: grn.grnNumber,
          poId: grn.poId,
          receivedDate: grn.receivedDate,
          notes: grn.notes ?? null,
          receivedById: grn.receivedById,
          receivedBy: grn.receivedBy,
          createdAt: grn.createdAt instanceof Date ? grn.createdAt.toISOString() : grn.createdAt,
          lines,
        };
      })
    : [];

  return {
    ...po,
    projectId: po.projectId || '',
    projectCode: po.projectCode || PO_NUMBER_CONFIG.defaultProjectCode,
    vendorId: po.vendorId || '',
    subtotal: Number(po.subtotal ?? 0),
    taxRate: Number(po.taxRate ?? 18),
    taxAmount: Number(po.taxAmount ?? 0),
    roundOff: Number(po.roundOff ?? 0),
    grandTotal: Number(po.grandTotal ?? 0),
    createdBy: po.createdByName || po.createdBy?.name || po.createdBy?.email || '',
    paymentTermsMilestones: Array.isArray(po.paymentTermsMilestones) ? po.paymentTermsMilestones : [],
    termsAndConditions: Array.isArray(po.termsAndConditions) ? po.termsAndConditions : [],
    items: Array.isArray(po.items)
      ? po.items
          .slice()
          .sort((a: any, b: any) => a.srNo - b.srNo)
          .map((item: any) => {
            const orderedQty = Number(item.qty ?? 0);
            const receivedQty = receivedByLineId.get(item.id) || 0;
            const remainingQty = Math.max(0, Number((orderedQty - receivedQty).toFixed(3)));
            return {
              ...item,
              qty: orderedQty,
              rate: Number(item.rate ?? 0),
              discountPercent: Number(item.discountPercent ?? 0),
              taxPercent: Number(item.taxPercent ?? 18),
              total: Number(item.total ?? 0),
              receivedQty,
              remainingQty,
            };
          })
      : [],
    goodsReceipts: serializedReceipts,
    attachments: Array.isArray(po.attachments)
      ? po.attachments.map((att: any) => ({
          id: att.id,
          name: att.name,
          size: att.size,
          type: att.mimeType,
          uploadedAt: att.uploadedAt,
          url: `/api/purchase-orders/${po.id}/attachments/${att.id}`,
        }))
      : [],
  };
}

export function serializeActivityLog(log: any) {
  return {
    id: log.id,
    poId: log.poId,
    poNumber: log.poNumber,
    timestamp: log.timestamp instanceof Date ? log.timestamp.toISOString() : log.timestamp,
    action: log.action,
    actor: log.actorName,
    actorId: log.actorId,
    details: log.details,
  };
}
