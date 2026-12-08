// Phase 5 step 3: client-side GST preview mirroring the server calculation
// (server/src/utils/poHelpers.ts + gst.ts). The server remains authoritative
// at finalise; this only drives the live preview in the PO builder/PDF.

export const GST_RATE_OPTIONS = [0, 5, 12, 18, 28] as const;

export type PoTaxType = 'INTRA' | 'INTER';

const STATE_NAME_TO_CODE: Record<string, string> = {
  'andhra pradesh': '37',
  'arunachal pradesh': '12',
  assam: '18',
  bihar: '10',
  chhattisgarh: '22',
  goa: '30',
  gujarat: '24',
  haryana: '06',
  'himachal pradesh': '02',
  jharkhand: '20',
  karnataka: '29',
  kerala: '32',
  'madhya pradesh': '23',
  maharashtra: '27',
  manipur: '14',
  meghalaya: '17',
  mizoram: '15',
  nagaland: '13',
  odisha: '21',
  punjab: '03',
  rajasthan: '08',
  sikkim: '11',
  'tamil nadu': '33',
  telangana: '36',
  tripura: '16',
  'uttar pradesh': '09',
  uttarakhand: '05',
  'west bengal': '19',
  'andaman and nicobar islands': '35',
  chandigarh: '04',
  'dadra and nagar haveli and daman and diu': '26',
  delhi: '07',
  'jammu and kashmir': '01',
  ladakh: '38',
  lakshadweep: '31',
  puducherry: '34',
};

export function normalizeStateName(state?: string | null): string {
  return (state || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function resolveStateCode(
  state?: string | null,
  stateCode?: string | null,
  gstin?: string | null
): string {
  const normalizedGstin = (gstin || '').trim().toUpperCase();
  if (/^\d{2}/.test(normalizedGstin)) return normalizedGstin.slice(0, 2);
  const explicit = (stateCode || '').trim();
  if (explicit) return explicit;
  return STATE_NAME_TO_CODE[normalizeStateName(state)] || '';
}

export function resolvePreviewTaxType(input: {
  companyState?: string | null;
  companyStateCode?: string | null;
  vendorState?: string | null;
  vendorGstin?: string | null;
}): { taxType: PoTaxType; vendorStateCode: string; companyStateCode: string } {
  const companyStateCode =
    (input.companyStateCode || '').trim() ||
    STATE_NAME_TO_CODE[normalizeStateName(input.companyState)] ||
    '';
  const vendorStateCode = resolveStateCode(input.vendorState, '', input.vendorGstin);

  if (vendorStateCode && companyStateCode) {
    return {
      taxType: vendorStateCode === companyStateCode ? 'INTRA' : 'INTER',
      vendorStateCode,
      companyStateCode,
    };
  }
  if (normalizeStateName(input.vendorState) && normalizeStateName(input.companyState)) {
    return {
      taxType:
        normalizeStateName(input.vendorState) === normalizeStateName(input.companyState)
          ? 'INTRA'
          : 'INTER',
      vendorStateCode,
      companyStateCode,
    };
  }
  return { taxType: 'INTRA', vendorStateCode, companyStateCode };
}

function round2(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export interface TaxPreviewLine {
  total: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  taxAmount: number;
}

export interface TaxPreview {
  lines: TaxPreviewLine[];
  subtotal: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  taxAmount: number;
  taxRate: number;
}

export function calculateTaxPreview(
  items: Array<{ qty: number; rate: number; discountPercent?: number; taxPercent?: number }>,
  taxType: PoTaxType
): TaxPreview {
  const lines = items.map((item) => {
    const taxable = round2(
      Number(item.qty || 0) * Number(item.rate || 0) * (1 - Number(item.discountPercent || 0) / 100)
    );
    const rate = Number(item.taxPercent ?? 18) || 0;
    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;
    if (taxType === 'INTER') {
      igstAmount = round2((taxable * rate) / 100);
    } else {
      cgstAmount = round2((taxable * rate) / 200);
      sgstAmount = round2((taxable * rate) / 200);
    }
    return {
      total: taxable,
      cgstAmount,
      sgstAmount,
      igstAmount,
      taxAmount: round2(cgstAmount + sgstAmount + igstAmount),
    };
  });

  const subtotal = round2(lines.reduce((sum, l) => sum + l.total, 0));
  const cgstAmount = round2(lines.reduce((sum, l) => sum + l.cgstAmount, 0));
  const sgstAmount = round2(lines.reduce((sum, l) => sum + l.sgstAmount, 0));
  const igstAmount = round2(lines.reduce((sum, l) => sum + l.igstAmount, 0));
  const taxAmount = round2(cgstAmount + sgstAmount + igstAmount);

  const rates = items.map((item) => Number(item.taxPercent ?? 18) || 0);
  const distinct = [...new Set(rates)];
  const taxRate =
    distinct.length === 1 ? distinct[0] : subtotal > 0 ? round2((taxAmount / subtotal) * 100) : 18;

  return { lines, subtotal, cgstAmount, sgstAmount, igstAmount, taxAmount, taxRate };
}
