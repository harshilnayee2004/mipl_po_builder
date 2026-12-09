import React from 'react';
import type { PurchaseOrder, CompanySettings } from '../../types';
import { formatCurrency, formatDate, formatIndianNumber, numberToWordsIndian } from '../../utils/formatters';
import { resolveSettingsLogoSrc } from '../../services/apiService';
import '../../styles/purchase-order-print.css';

interface PurchaseOrderDocumentProps {
  po: PurchaseOrder;
  settings: CompanySettings;
  id?: string;
}

const companyDefaults = {
  addressLine1: '506, 5th Floor, Aarya Epoch, Opp. Passport Seva Kendra - 2,',
  phone: '+91-079-27495348, 27470712, 27470713',
  fax: '079-27470714',
  email: 'info@miplsolns.com',
  website: 'www.miplsolns.com',
  cinNo: 'U31501GJ2014PTC078341',
  gstin: '24AAJCM0488L1Z4',
  panNo: 'AAJCM0488L',
};

export const PurchaseOrderDocument: React.FC<PurchaseOrderDocumentProps> = ({ po, settings, id = 'po-print-root' }) => {
  // Phase 5 step 3: tax treatment comes from the server-stored taxType when
  // present; older POs fall back to comparing state codes / vendor state.
  const companyStateCode = po.stateCode || settings.stateCode || '24';
  const vendorStateCode = po.vendorStateCode || (/^\d{2}/.test(po.vendorGstNo || '') ? (po.vendorGstNo || '').slice(0, 2) : '');
  const isInterstate = po.taxType
    ? po.taxType === 'INTER'
    : vendorStateCode
      ? vendorStateCode !== companyStateCode
      : !!po.vendorState && po.vendorState.trim().toLowerCase() !== 'gujarat';
  // Phase 5 fix 1: old POs have no stored GST split (gstSplitStored false,
  // null split fields) — display their stored total tax only, split half/half
  // CGST/SGST for intra-state or as IGST for inter-state, and hide line tax.
  const isOldPO = po.gstSplitStored === false;
  const hasSplit = !isOldPO && ((po.cgstAmount || 0) + (po.sgstAmount || 0) + (po.igstAmount || 0) > 0);
  const cgstAmount = isOldPO
    ? isInterstate
      ? 0
      : Number((po.taxAmount / 2).toFixed(2))
    : po.cgstAmount ?? (hasSplit ? 0 : isInterstate ? 0 : Number((po.taxAmount / 2).toFixed(2)));
  const sgstAmount = isOldPO
    ? isInterstate
      ? 0
      : Number((po.taxAmount - cgstAmount).toFixed(2))
    : po.sgstAmount ?? (hasSplit ? 0 : isInterstate ? 0 : Number((po.taxAmount - cgstAmount).toFixed(2)));
  const igstAmount = isOldPO
    ? isInterstate
      ? po.taxAmount
      : 0
    : po.igstAmount ?? (hasSplit ? 0 : isInterstate ? po.taxAmount : 0);
  const defaultPaymentLines = (settings.defaultPaymentTerms || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  const paymentTerms = po.paymentTermsMilestones?.length
    ? po.paymentTermsMilestones.map((milestone) => `${milestone.percentage > 0 ? `${milestone.percentage}% ` : ''}${milestone.condition}`)
    : defaultPaymentLines.length > 0
      ? defaultPaymentLines
      : ['50% After acceptance of PO.', '50% against successful testing video before dispatch; faulty components shall be replaced free of cost.'];
  const defaultDeliveryLines = (settings.defaultDeliveryTerms || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  const terms = po.termsAndConditions?.length
    ? po.termsAndConditions
    : defaultDeliveryLines.length > 0
      ? defaultDeliveryLines
      : settings.defaultTerms?.length
        ? settings.defaultTerms
        : ['The delivery at 506, Aarya Epoch, Nr. Vijay Cross Road, Opp. Passport Seva Kendra, Navrangpura, Ahmedabad, Gujarat - 380009 within 25 days from the date of PO.'];
  const hasBankDetails = !!(settings.bankName || settings.bankAccountNumber || settings.bankIfscCode);
  const paymentTermsRowCount = Math.max(paymentTerms.length, 1);
  const termsRowCount = Math.max(terms.length, 1);
  const uploadedLogoSrc = resolveSettingsLogoSrc(settings);
  const addressLine = [settings.addressLine1, settings.addressLine2].filter(Boolean).join(' ');
  const cityStateLine = [
    settings.city,
    [settings.state, settings.pincode].filter(Boolean).join(' - '),
  ]
    .filter(Boolean)
    .join(', ');
  const contactParts = [
    settings.phone ? `Tel: ${settings.phone}` : '',
    settings.fax ? `Fax: ${settings.fax}` : '',
    settings.email ? `E-Mail: ${settings.email}` : '',
    settings.website ? `Website: ${settings.website}` : '',
  ].filter(Boolean);

  return (
    <article id={id} className="po-document">
      <div className="po-header-image-container">
        {uploadedLogoSrc ? (
          <div
            className="po-header-letterhead"
            style={{
              width: '194mm',
              display: 'flex',
              alignItems: 'center',
              gap: '3mm',
              padding: '2mm 3mm',
              borderTop: '0.25mm solid #000',
              borderLeft: '0.25mm solid #000',
              borderRight: '0.25mm solid #000',
              borderBottom: '0.6mm solid #002060',
              background: '#fff',
            }}
          >
            <div style={{ width: '32mm', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <img
                src={uploadedLogoSrc}
                alt={settings.companyName || 'Company logo'}
                style={{ maxWidth: '32mm', maxHeight: '20mm', objectFit: 'contain', display: 'block' }}
              />
            </div>
            <div style={{ flex: 1, textAlign: 'center', lineHeight: 1.25 }}>
              <div style={{ fontSize: '13pt', fontWeight: 700, color: '#002060', textTransform: 'uppercase', letterSpacing: '0.3pt' }}>
                {settings.companyName}
              </div>
              {settings.tagline && (
                <div style={{ fontSize: '8.5pt', fontStyle: 'italic', color: '#b91c1c', marginBottom: '0.6mm' }}>
                  {settings.tagline}
                </div>
              )}
              {addressLine && <div style={{ fontSize: '8pt' }}>{addressLine}</div>}
              {cityStateLine && <div style={{ fontSize: '8pt' }}>{cityStateLine}</div>}
              {contactParts.length > 0 && <div style={{ fontSize: '7.5pt', marginTop: '0.4mm' }}>{contactParts.join('  ')}</div>}
              {settings.cinNo && <div style={{ fontSize: '7.5pt', fontWeight: 600 }}>CIN NO.: {settings.cinNo}</div>}
            </div>
          </div>
        ) : (
          <img className="po-header-image" src="/po/mipl-header.png" alt="Maharshi Industries Private Limited" style={{ width: '100%', display: 'block', borderTop: '0.25mm solid #000', borderLeft: '0.25mm solid #000', borderRight: '0.25mm solid #000', borderBottom: 'none', marginBottom: 0 }} />
        )}
      </div>

      <table className="po-table po-title-table"><tbody><tr><td>Purchase Order</td></tr><tr><td className="po-gstin">GSTIN: {settings.gstin || companyDefaults.gstin}</td></tr></tbody></table>

      <table className="po-table po-info-table">
        <colgroup><col className="po-info-label" /><col className="po-info-value" /><col className="po-info-label" /><col className="po-info-value" /></colgroup>
        <tbody>
          <tr><th>PO No.:</th><td>{po.poNumber}</td><th>Date Of Supply:</th><td>{formatDate(po.dateOfSupply)}</td></tr>
          <tr><th>PO Date:</th><td>{formatDate(po.poDate)}</td><th>Pan No.:</th><td>{po.panNo || settings.panNo || companyDefaults.panNo}</td></tr>
          <tr><th>Reverse Charge (Y/N):</th><td>{po.reverseCharge || 'N'}</td><th>Fax:</th><td>{po.fax || settings.fax || companyDefaults.fax}</td></tr>
          <tr><th>State:</th><td>{po.state || 'Gujarat'}</td><th>(T):</th><td>{po.phone || settings.phone || companyDefaults.phone}</td></tr>
          <tr><th>Code:</th><td>{po.stateCode || '24'}</td><th>E-Mail:</th><td>{po.email || settings.email || companyDefaults.email}</td></tr>
        </tbody>
      </table>

      <table className="po-table po-vendor-table">
        <colgroup><col className="po-vendor-label" /><col className="po-vendor-value" /><col className="po-vendor-label-small" /><col className="po-vendor-value-small" /></colgroup>
        <thead><tr><th colSpan={4}>Name Of Party</th></tr></thead>
        <tbody>
          <tr><th>Name:</th><td colSpan={3} className="po-uppercase">{po.vendorName}</td></tr>
          <tr><th>Contact Person:</th><td colSpan={3}>{po.contactPerson}</td></tr>
          <tr><th>(M.):</th><td>{po.vendorPhone}</td><th>E-Mail:</th><td>{po.vendorEmail}</td></tr>
          <tr><th>Address:</th><td colSpan={3} className="po-preserve-lines">{po.vendorAddress}</td></tr>
          <tr><th>GST No.:</th><td colSpan={3}>{po.vendorGstNo}</td></tr>
          <tr><th>State:</th><td colSpan={3}>{po.vendorState}</td></tr>
        </tbody>
      </table>

      <table className="po-table po-items-table">
        <colgroup><col className="po-item-number" /><col className="po-item-description" /><col className="po-item-quantity" /><col className="po-item-rate" /><col className="po-item-gst" /><col className="po-item-total" /><col className="po-item-tax" /></colgroup>
        <thead><tr><th>Sr.<br />No.</th><th>Description</th><th>Qty</th><th>Rate</th><th>GST%</th><th>Total</th><th>Tax Amt</th></tr></thead>
        <tbody>{po.items.map((item, index) => <tr key={item.id || index}><td className="po-center">{item.srNo || index + 1}</td><td className="po-preserve-lines">{item.description}{item.hsnCode ? <><br />HSN: {item.hsnCode}</> : null}</td><td className="po-center">{item.qty}</td><td className="po-number">{formatIndianNumber(item.rate, 2)}</td><td className="po-center">{item.taxPercent ?? po.taxRate ?? 18}%</td><td className="po-number">{formatIndianNumber(item.total, 2)}</td><td className="po-number">{isOldPO ? '—' : formatIndianNumber(item.taxAmount ?? ((item.cgstAmount || 0) + (item.sgstAmount || 0) + (item.igstAmount || 0)), 2)}</td></tr>)}</tbody>
      </table>

      <table className="po-table po-totals-table">
        <colgroup><col className="po-totals-label" /><col className="po-totals-value" /></colgroup>
        <tbody>
          <tr><th>Total</th><td>{formatCurrency(po.subtotal, po.currency || 'INR')}</td></tr>
          {isInterstate ? (
            <tr><th>Add: IGST</th><td>{formatCurrency(igstAmount, po.currency || 'INR')}</td></tr>
          ) : (
            <>
              <tr><th>Add: CGST</th><td>{formatCurrency(cgstAmount, po.currency || 'INR')}</td></tr>
              <tr><th>Add: SGST</th><td>{formatCurrency(sgstAmount, po.currency || 'INR')}</td></tr>
            </>
          )}
          <tr><th>Round Off</th><td>{formatCurrency(po.roundOff, po.currency || 'INR')}</td></tr>
        </tbody>
        <tfoot><tr><th>Total Value</th><td>{formatCurrency(po.grandTotal, po.currency || 'INR')}</td></tr></tfoot>
      </table>

      <table className="po-table po-amount-table"><colgroup><col className="po-full-column" /></colgroup><tbody><tr><th>Amount In Words: <span>{po.amountInWords || numberToWordsIndian(po.grandTotal)}</span></th></tr></tbody></table>

      {hasBankDetails && (
        <table className="po-table po-amount-table" style={{ marginTop: '2mm' }}><colgroup><col className="po-full-column" /></colgroup><tbody>
          <tr><th>Bank Details: <span>
            {[settings.bankName, settings.bankAccountNumber ? `A/c ${settings.bankAccountNumber}` : '', settings.bankIfscCode ? `IFSC ${settings.bankIfscCode}` : ''].filter(Boolean).join(' · ')}
          </span></th></tr>
        </tbody></table>
      )}

      <table className="po-table po-terms-table">
        <colgroup><col className="po-term-number" /><col className="po-term-label" /><col className="po-term-content" /></colgroup>
        <thead><tr><th colSpan={3}>Terms &amp; Conditions:</th></tr></thead>
        <tbody>
          {paymentTerms.map((term, index) => (
            <tr key={`payment-${index}`}>
              {index === 0 ? <th rowSpan={paymentTermsRowCount}>1</th> : null}
              {index === 0 ? <th rowSpan={paymentTermsRowCount}>Payment Terms:</th> : null}
              <td>{term}</td>
            </tr>
          ))}
          {terms.map((term, index) => (
            <tr key={`terms-${index}`}>
              {index === 0 ? <th rowSpan={termsRowCount}>2</th> : null}
              {index === 0 ? <th rowSpan={termsRowCount}>Terms &amp; Condition:</th> : null}
              <td>{term}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <table className="po-table po-signature-table">
        <colgroup><col className="po-stamp-column" /><col className="po-signature-column" /></colgroup>
        <tbody><tr><td><img className="po-stamp-image" src="/po/mipl-stempt.png" alt="Company stamp" /></td><td><img className="po-signature-image" src="/po/signature.png" alt="Authorized signature" /></td></tr></tbody>
      </table>

      <table className="po-table po-jurisdiction-table"><colgroup><col className="po-full-column" /></colgroup><tbody><tr><th>Subject To {settings.jurisdictionCity || 'Ahmedabad'} Jurisdiction</th></tr></tbody></table>
    </article>
  );
};
