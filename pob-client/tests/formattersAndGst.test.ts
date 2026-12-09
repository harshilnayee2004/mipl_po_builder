import { describe, it, expect } from 'vitest';
import {
  formatCurrency,
  formatIndianNumber,
  formatDate,
  formatDateTime,
  numberToWordsIndian,
} from '../src/utils/formatters';
import {
  resolvePreviewTaxType,
  calculateTaxPreview,
  resolveStateCode,
} from '../src/utils/gst';

describe('pob-client formatters', () => {
  it('formats INR currency and Indian numbers with lakh/crore grouping', () => {
    expect(formatCurrency(123456)).toBe('₹1,23,456.00');
    expect(formatCurrency(0)).toBe('₹0.00');
    expect(formatCurrency(Number.NaN)).toBe('₹0.00');
    expect(formatIndianNumber(1234567.5, 2)).toBe('12,34,567.50');
    expect(numberToWordsIndian(1250)).toMatch(/One Thousand Two Hundred Fifty/i);
  });

  it('formats dates consistently as DD-MM-YYYY', () => {
    expect(formatDate('2026-12-09')).toBe('09-12-2026');
    expect(formatDate('09-12-2026')).toBe('09-12-2026');
    expect(formatDate('2026-12-09', 'iso')).toBe('2026-12-09');
    expect(formatDate('')).toBe('-');
    expect(formatDate(new Date('2026-04-01T10:30:00Z'))).toBe('01-04-2026');
    expect(formatDateTime('')).toBe('-');
  });
});

describe('pob-client GST preview & calculation', () => {
  it('resolves INTRA vs INTER tax type from company/vendor state and GSTIN', () => {
    expect(
      resolvePreviewTaxType({
        companyState: 'Gujarat',
        companyStateCode: '24',
        vendorState: 'Gujarat',
      }).taxType
    ).toBe('INTRA');

    expect(
      resolvePreviewTaxType({
        companyState: 'Gujarat',
        companyStateCode: '24',
        vendorGstin: '27FSQPK8765M1ZI',
      }).taxType
    ).toBe('INTER');

    expect(resolveStateCode('Maharashtra', '', '')).toBe('27');
    expect(resolveStateCode('', '', '29ABCDE1234F1Z5')).toBe('29');
  });

  it('splits intra-state tax into CGST+SGST and inter-state into IGST with discount and mixed rates', () => {
    const intra = calculateTaxPreview(
      [{ qty: 2, rate: 1000, discountPercent: 10, taxPercent: 18 }],
      'INTRA'
    );
    expect(intra.subtotal).toBe(1800);
    expect(intra.cgstAmount).toBe(162);
    expect(intra.sgstAmount).toBe(162);
    expect(intra.igstAmount).toBe(0);
    expect(intra.taxAmount).toBe(324);

    const inter = calculateTaxPreview(
      [
        { qty: 1, rate: 1000, taxPercent: 18 },
        { qty: 2, rate: 500, taxPercent: 5 },
      ],
      'INTER'
    );
    expect(inter.subtotal).toBe(2000);
    expect(inter.cgstAmount).toBe(0);
    expect(inter.sgstAmount).toBe(0);
    expect(inter.igstAmount).toBe(230);
    expect(inter.taxAmount).toBe(230);
  });
});
