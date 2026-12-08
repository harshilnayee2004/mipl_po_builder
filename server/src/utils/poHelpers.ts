import { Prisma } from '../../prisma/client';
import { getIndianFiscalYear, PO_NUMBER_CONFIG } from '../services/poNumberService';
import { resolveTaxType } from './gst';

export interface POItemInput {
  productId?: string | null;
  srNo?: number;
  description: string;
  qty: number;
  unit?: string;
  rate: number;
  discountPercent?: number;
  taxPercent?: number;
  hsnCode?: string | null;
}

function round2(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/**
 * Phase 5 step 2: server-side PO financials with per-line GST split.
 * Each line carries its own GST rate (taxPercent, defaulting to the legacy
 * single taxRate). INTRA state: CGST = SGST = half the rate. INTER state:
 * IGST = full rate. All amounts are rounded to 2 decimals per line; PO tax
 * totals are the sums of the rounded per-line components, so the split always
 * adds up to taxAmount. Client-supplied totals are never trusted — callers
 * must use these server-calculated values.
 */
export function calculatePOFinancials(
  items: POItemInput[],
  taxRate = 18,
  opts?: { taxType?: 'INTRA' | 'INTER' }
) {
  const taxType = opts?.taxType === 'INTER' ? 'INTER' : 'INTRA';
  const fallbackRate = Number(taxRate) || 0;

  const normalizedItems = items.map((item, idx) => {
    const qty = Number(item.qty) || 0;
    const rate = Number(item.rate) || 0;
    const discountPercent = Number(item.discountPercent ?? 0) || 0;
    const taxPercent =
      item.taxPercent === undefined || item.taxPercent === null
        ? fallbackRate
        : Number(item.taxPercent) || 0;
    const gross = qty * rate;
    const lineTotal = round2(gross * (1 - discountPercent / 100));

    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;
    if (taxType === 'INTER') {
      igstAmount = round2((lineTotal * taxPercent) / 100);
    } else {
      cgstAmount = round2((lineTotal * taxPercent) / 200);
      sgstAmount = round2((lineTotal * taxPercent) / 200);
    }
    const lineTaxAmount = round2(cgstAmount + sgstAmount + igstAmount);

    return {
      productId: item.productId || null,
      srNo: item.srNo ?? idx + 1,
      description: item.description.trim(),
      qty,
      unit: (item.unit || 'Pcs').trim(),
      rate,
      discountPercent,
      taxPercent,
      hsnCode: (item.hsnCode || '').trim(),
      cgstAmount,
      sgstAmount,
      igstAmount,
      taxAmount: lineTaxAmount,
      total: lineTotal,
    };
  });

  const subtotal = round2(normalizedItems.reduce((sum, item) => sum + item.total, 0));
  const cgstAmount = round2(normalizedItems.reduce((sum, item) => sum + item.cgstAmount, 0));
  const sgstAmount = round2(normalizedItems.reduce((sum, item) => sum + item.sgstAmount, 0));
  const igstAmount = round2(normalizedItems.reduce((sum, item) => sum + item.igstAmount, 0));
  const taxAmount = round2(cgstAmount + sgstAmount + igstAmount);

  // Legacy single-rate field: the uniform line rate when all lines share one,
  // otherwise the effective rate implied by the tax total.
  const distinctRates = [...new Set(normalizedItems.map((item) => item.taxPercent))];
  const effectiveTaxRate =
    distinctRates.length === 1
      ? distinctRates[0]
      : subtotal > 0
        ? round2((taxAmount / subtotal) * 100)
        : fallbackRate;

  const rawGrandTotal = subtotal + taxAmount;
  const grandTotal = Math.round(rawGrandTotal);
  const roundOff = round2(grandTotal - rawGrandTotal);

  return {
    items: normalizedItems,
    subtotal,
    taxRate: effectiveTaxRate,
    taxAmount,
    cgstAmount,
    sgstAmount,
    igstAmount,
    taxType,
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
    hsnCode: p.hsnCode || '',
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

  // Phase 5 fix 1: old POs (no stored GST split) expose null splits/line tax
  // and a display-only derived taxType — their stored totals are returned
  // exactly as-is and nothing is recalculated or written back.
  const gstSplitStored = po.gstSplitStored === true;
  const derivedTaxType = gstSplitStored
    ? po.taxType === 'INTER'
      ? 'INTER'
      : 'INTRA'
    : resolveTaxType({
        companyState: po.state,
        companyStateCode: po.stateCode,
        vendorState: po.vendorState,
        vendorStateCode: po.vendorStateCode,
        vendorGstin: po.vendorGstNo,
      }).taxType === 'INTER'
      ? 'INTER'
      : 'INTRA';

  return {
    ...po,
    projectId: po.projectId || '',
    projectCode: po.projectCode || PO_NUMBER_CONFIG.defaultProjectCode,
    vendorId: po.vendorId || '',
    subtotal: Number(po.subtotal ?? 0),
    taxRate: Number(po.taxRate ?? 18),
    taxAmount: Number(po.taxAmount ?? 0),
    gstSplitStored,
    cgstAmount: gstSplitStored ? Number(po.cgstAmount ?? 0) : null,
    sgstAmount: gstSplitStored ? Number(po.sgstAmount ?? 0) : null,
    igstAmount: gstSplitStored ? Number(po.igstAmount ?? 0) : null,
    taxType: derivedTaxType,
    vendorStateCode: po.vendorStateCode || '',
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
              hsnCode: item.hsnCode || '',
              cgstAmount: gstSplitStored ? Number(item.cgstAmount ?? 0) : null,
              sgstAmount: gstSplitStored ? Number(item.sgstAmount ?? 0) : null,
              igstAmount: gstSplitStored ? Number(item.igstAmount ?? 0) : null,
              taxAmount: gstSplitStored ? Number(item.taxAmount ?? 0) : null,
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
