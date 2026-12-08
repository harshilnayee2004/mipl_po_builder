// Phase 5: GSTIN / Indian state helpers shared by company settings, vendors
// and PO tax calculation. GSTIN format: 2-digit state code + 5-letter PAN +
// 4 digits + 1 letter + 1 alphanumeric (entity) + 'Z' + 1 alphanumeric
// (checksum) = 15 characters, e.g. 24AAJCM0488L1Z4 (Gujarat).

export const GSTIN_REGEX = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export function normalizeGstin(gstin?: string | null): string {
  return (gstin || '').trim().toUpperCase();
}

export function isValidGstin(gstin?: string | null): boolean {
  const normalized = normalizeGstin(gstin);
  return normalized === '' || GSTIN_REGEX.test(normalized);
}

/** State code is derived from the first 2 digits of a GSTIN when present. */
export function stateCodeFromGstin(gstin?: string | null): string {
  const normalized = normalizeGstin(gstin);
  return /^\d{2}/.test(normalized) ? normalized.slice(0, 2) : '';
}

export function normalizeStateName(state?: string | null): string {
  return (state || '')
    .trim()
    .toLowerCase()
    .replace(/\s*&\s*/g, ' and ')
    .replace(/\s+/g, ' ');
}

// Indian state / UT name (lowercase) -> GST state code.
export const STATE_NAME_TO_CODE: Record<string, string> = {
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
  // Phase 5 fix 3: recognised aliases / historical names
  orissa: '21',
  pondicherry: '34',
  'nct of delhi': '07',
  'daman and diu': '26',
  'dadra and nagar haveli': '26',
  uttaranchal: '05',
};

export const GST_STATE_CODES = new Set(Object.values(STATE_NAME_TO_CODE));

export function isKnownStateCode(code?: string | null): boolean {
  return GST_STATE_CODES.has((code || '').trim());
}

/** Canonical state list for dropdowns (name -> GST code). */
export const GST_STATE_LIST: Array<{ name: string; code: string }> = [
  { name: 'Andhra Pradesh', code: '37' },
  { name: 'Arunachal Pradesh', code: '12' },
  { name: 'Assam', code: '18' },
  { name: 'Bihar', code: '10' },
  { name: 'Chhattisgarh', code: '22' },
  { name: 'Goa', code: '30' },
  { name: 'Gujarat', code: '24' },
  { name: 'Haryana', code: '06' },
  { name: 'Himachal Pradesh', code: '02' },
  { name: 'Jharkhand', code: '20' },
  { name: 'Karnataka', code: '29' },
  { name: 'Kerala', code: '32' },
  { name: 'Madhya Pradesh', code: '23' },
  { name: 'Maharashtra', code: '27' },
  { name: 'Manipur', code: '14' },
  { name: 'Meghalaya', code: '17' },
  { name: 'Mizoram', code: '15' },
  { name: 'Nagaland', code: '13' },
  { name: 'Odisha', code: '21' },
  { name: 'Punjab', code: '03' },
  { name: 'Rajasthan', code: '08' },
  { name: 'Sikkim', code: '11' },
  { name: 'Tamil Nadu', code: '33' },
  { name: 'Telangana', code: '36' },
  { name: 'Tripura', code: '16' },
  { name: 'Uttar Pradesh', code: '09' },
  { name: 'Uttarakhand', code: '05' },
  { name: 'West Bengal', code: '19' },
  { name: 'Andaman and Nicobar Islands', code: '35' },
  { name: 'Chandigarh', code: '04' },
  { name: 'Dadra and Nagar Haveli and Daman and Diu', code: '26' },
  { name: 'Delhi', code: '07' },
  { name: 'Jammu and Kashmir', code: '01' },
  { name: 'Ladakh', code: '38' },
  { name: 'Lakshadweep', code: '31' },
  { name: 'Puducherry', code: '34' },
];

/**
 * Phase 5 fix 3: validate a (state, stateCode, GSTIN) combination and derive
 * the state code. Unknown state names, unknown GSTIN prefixes and
 * GSTIN/state mismatches are errors. Derivation order: GSTIN prefix, then
 * state name, then an explicit known stateCode.
 */
export function validateAndDeriveStateCode(input: {
  state?: string | null;
  stateCode?: string | null;
  gstin?: string | null;
}): { error?: string; stateCode: string } {
  const stateName = (input.state || '').trim();
  const explicitCode = (input.stateCode || '').trim();
  const gstin = normalizeGstin(input.gstin);
  const codeForName = stateName ? stateCodeForStateName(stateName) : '';

  if (stateName && !codeForName) {
    return { error: `Unknown state "${stateName}". Select a valid Indian state.`, stateCode: '' };
  }

  const gstinPrefix = stateCodeFromGstin(gstin);
  if (gstin) {
    if (!gstinPrefix || !GST_STATE_CODES.has(gstinPrefix)) {
      return { error: 'GSTIN state prefix is not a recognised GST state code.', stateCode: '' };
    }
    if (codeForName && gstinPrefix !== codeForName) {
      return {
        error: `GSTIN state prefix (${gstinPrefix}) does not match the state (${stateName}).`,
        stateCode: '',
      };
    }
    return { stateCode: gstinPrefix };
  }

  if (codeForName) return { stateCode: codeForName };
  // An explicit code is only validated when it would actually be used
  // (GSTIN prefix and state name both win over it, per derivation order).
  if (explicitCode && !GST_STATE_CODES.has(explicitCode)) {
    return { error: `Unknown state code "${explicitCode}".`, stateCode: '' };
  }
  return { stateCode: explicitCode };
}

export function stateCodeForStateName(state?: string | null): string {
  return STATE_NAME_TO_CODE[normalizeStateName(state)] || '';
}

/**
 * Resolve the GST state code for a party: GSTIN prefix wins, then an explicit
 * stateCode, then the state name. Returns '' when nothing is known.
 */
export function resolveStateCode(input: {
  state?: string | null;
  stateCode?: string | null;
  gstin?: string | null;
}): string {
  const fromGstin = stateCodeFromGstin(input.gstin);
  if (fromGstin) return fromGstin;
  const explicit = (input.stateCode || '').trim();
  if (explicit) return explicit;
  return stateCodeForStateName(input.state);
}

export type TaxType = 'INTRA' | 'INTER';

/**
 * Determine CGST/SGST (INTRA) vs IGST (INTER) treatment for a PO.
 * Returns taxType null when the vendor state cannot be determined at all
 * (callers block finalise in that case).
 */
export function resolveTaxType(input: {
  companyState?: string | null;
  companyStateCode?: string | null;
  vendorState?: string | null;
  vendorStateCode?: string | null;
  vendorGstin?: string | null;
}): { taxType: TaxType | null; vendorStateCode: string; companyStateCode: string } {
  const companyStateCode =
    (input.companyStateCode || '').trim() || stateCodeForStateName(input.companyState);
  const vendorStateCode = resolveStateCode({
    state: input.vendorState,
    stateCode: input.vendorStateCode,
    gstin: input.vendorGstin,
  });

  if (vendorStateCode && companyStateCode) {
    return {
      taxType: vendorStateCode === companyStateCode ? 'INTRA' : 'INTER',
      vendorStateCode,
      companyStateCode,
    };
  }

  const vendorStateName = normalizeStateName(input.vendorState);
  const companyStateName = normalizeStateName(input.companyState);
  if (vendorStateName && companyStateName) {
    return {
      taxType: vendorStateName === companyStateName ? 'INTRA' : 'INTER',
      vendorStateCode,
      companyStateCode,
    };
  }

  // No vendor state/GSTIN/code at all -> unknown (block finalise).
  if (!vendorStateCode && !vendorStateName) {
    return { taxType: null, vendorStateCode, companyStateCode };
  }

  // Vendor known but company code/name missing: fall back to comparing codes
  // when both exist (handled above); otherwise treat as INTRA.
  return { taxType: 'INTRA', vendorStateCode, companyStateCode };
}
