import React from 'react';
import type { PurchaseOrder, CompanySettings } from '../../types';
import { formatDate, numberToWordsIndian } from '../../utils/formatters';

interface PurchaseOrderDocumentProps {
  po: PurchaseOrder;
  settings: CompanySettings;
}

export const PurchaseOrderDocument: React.FC<PurchaseOrderDocumentProps> = ({ po, settings }) => {
  const isInterstate = (po.stateCode || '24') !== (po.vendorState === 'Gujarat' ? '24' : '27');
  const taxLabel = isInterstate ? `Add: Input ICGST @ ${po.taxRate || 18}%` : `Add: Input GST @ ${po.taxRate || 18}%`;

  return (
    <div
      id="po-print-root"
      className="bg-white text-black font-sans p-5 max-w-[820px] mx-auto text-[10.5px] leading-tight border border-black shadow-sm print:border-0 print:shadow-none print:max-w-none print:p-0 select-text"
      style={{ fontFamily: "'Calibri', 'Segoe UI', Arial, sans-serif" }}
    >
      {/* 1. Header Box — 3 Rows Layout */}
      <div className="border border-black p-2 mb-0 bg-white">
        {/* ROW 1: Logos and Images */}
        <div className="flex justify-between items-center gap-2">
          {/* Left: Logo (/po/mipl.png) spanning Row 1 & Row 2 */}
          <div className="w-20 flex-shrink-0 flex items-center justify-center p-0.5">
            <img
              src="/po/mipl.png"
              alt="Maharshi Logo"
              className="w-full h-full object-contain"
              onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
            />
          </div>

          {/* Center Column: Row 1 (Header Text) and Row 2 (Address) */}
          <div className="flex-1 flex flex-col items-center justify-center">
            {/* ROW 1: Title Header Image */}
            <img
              src="/po/mipl-text.png"
              alt="MAHARSHI INDUSTRIES PVT. LTD."
              className="h-12 w-auto object-contain mx-auto"
              onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
            />

            {/* ROW 2: Address (2 lines, centered) */}
            <div className="text-center text-[9.5px] text-black leading-tight mt-0.5">
              <p>{settings.addressLine1 || '506, 5th Floor, Aarya Epoch, Opp. Passport Seva Kendra - 2,'}</p>
              <p>{settings.addressLine2 || `Vijay Cross Road, Navrangpura, ${settings.city || 'Ahmedabad'}- ${settings.pincode || '380 009'}. ${settings.state || 'Gujarat'}, India`}</p>
            </div>
          </div>

          {/* Right: ISO Certification Seal (/po/iso-certi.png) spanning Row 1 & Row 2 */}
          <div className="w-20 flex-shrink-0 flex items-center justify-center p-0.5">
            <img
              src="/po/iso-certi.png"
              alt="ISO 9001 Certification Seal"
              className="w-full h-full object-contain"
              onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
            />
          </div>
        </div>

        {/* ROW 3: Rest of Details (2 lines, centered) */}
        <div className="text-center text-[9px] text-black leading-tight">
          <p>
            <span className="font-semibold">Tel :</span> {settings.phone || '+91-079-27495348, 27470712, 27470713'} <span className="font-semibold">Fax :</span> {settings.fax || '079-27470714'} <span className="font-semibold">E-Mail :</span> {settings.email || 'info@miplsolns.com'} <span className="font-semibold">Website :</span> {settings.website || 'www.miplsolns.com'}
          </p>
          <p className="font-bold text-[9.5px] mt-0.5">
            CIN No. : {settings.cinNo || 'U31501GJ2014PTC078341'}
          </p>
          {/* Blue Line */}
          <div className="w-full h-[2.5px] bg-[#002060] mt-1" />
        </div>
      </div>

      {/* 2. Title Bar */}
      <div className="border-x border-b border-black text-center bg-black text-white font-black text-[13px] py-1 tracking-widest uppercase">
        PURCHASE ORDER
      </div>
      <div className="border-x border-b border-black text-center font-bold text-[10.5px] py-0.5 bg-gray-100">
        GSTIN: {settings.gstin || '24AAJCM0488L1Z4'}
      </div>

      {/* 3. 4-Column Info Grid */}
      <table className="w-full border-x border-b border-black border-collapse text-[10.5px]">
        <tbody>
          <tr>
            <td className="w-[20%] font-bold border-r border-b border-black px-1.5 py-0.5">PO No :-</td>
            <td className="w-[30%] border-r border-b border-black px-1.5 py-0.5">{po.poNumber}</td>
            <td className="w-[18%] font-bold border-r border-b border-black px-1.5 py-0.5 text-right">Date Of Supply :</td>
            <td className="w-[32%] border-b border-black px-1.5 py-0.5">{formatDate(po.dateOfSupply)}</td>
          </tr>
          <tr>
            <td className="font-bold border-r border-b border-black px-1.5 py-0.5">PO Date :-</td>
            <td className="border-r border-b border-black px-1.5 py-0.5">{formatDate(po.poDate)}</td>
            <td className="font-bold border-r border-b border-black px-1.5 py-0.5 text-right">Pan No. :</td>
            <td className="border-b border-black px-1.5 py-0.5">{po.panNo || settings.panNo || 'AAJCM0488L'}</td>
          </tr>
          <tr>
            <td className="font-bold border-r border-b border-black px-1.5 py-0.5">Reverse Charge (Y/N) :-</td>
            <td className="border-r border-b border-black px-1.5 py-0.5">{po.reverseCharge || 'N'}</td>
            <td className="font-bold border-r border-b border-black px-1.5 py-0.5 text-right">Fax :</td>
            <td className="border-b border-black px-1.5 py-0.5">{po.fax || settings.fax || '079-27470714'}</td>
          </tr>
          <tr>
            <td className="font-bold border-r border-b border-black px-1.5 py-0.5">State :-</td>
            <td className="border-r border-b border-black px-1.5 py-0.5">{po.state || 'Gujarat'}</td>
            <td className="font-bold border-r border-b border-black px-1.5 py-0.5 text-right">(T) :</td>
            <td className="border-b border-black px-1.5 py-0.5">{po.phone || settings.phone || '079-27470712/13'}</td>
          </tr>
          <tr>
            <td className="font-bold border-r border-black px-1.5 py-0.5">Code :-</td>
            <td className="border-r border-black px-1.5 py-0.5">{po.stateCode || '24'}</td>
            <td className="font-bold border-r border-black px-1.5 py-0.5 text-right">E-Mail:</td>
            <td className="px-1.5 py-0.5">{po.email || settings.email || 'info@miplsolns.com'}</td>
          </tr>
        </tbody>
      </table>

      {/* 4. Name Of Party Box */}
      <div className="border-x border-b border-black bg-white font-bold px-1.5 py-0.5 text-[11px]">
        Name Of Party
      </div>
      <table className="w-full border-x border-b border-black border-collapse text-[10.5px]">
        <tbody>
          <tr>
            <td className="w-[18%] font-bold border-r border-b border-black px-1.5 py-0.5">Name :</td>
            <td colSpan={3} className="border-b border-black px-1.5 py-0.5 uppercase">{po.vendorName}</td>
          </tr>
          <tr>
            <td className="font-bold border-r border-b border-black px-1.5 py-0.5">Contact Person :</td>
            <td colSpan={3} className="border-b border-black px-1.5 py-0.5">{po.contactPerson || ''}</td>
          </tr>
          <tr>
            <td className="w-[18%] font-bold border-r border-b border-black px-1.5 py-0.5">(M.) :</td>
            <td className="w-[32%] border-r border-b border-black px-1.5 py-0.5">{po.vendorPhone || ''}</td>
            <td className="w-[12%] font-bold border-r border-b border-black px-1.5 py-0.5">E-Mail :-</td>
            <td className="w-[38%] border-b border-black px-1.5 py-0.5">{po.vendorEmail || ''}</td>
          </tr>
          <tr>
            <td className="font-bold border-r border-b border-black px-1.5 py-0.5">Address :</td>
            <td colSpan={3} className="border-b border-black px-1.5 py-0.5 leading-tight">{po.vendorAddress}</td>
          </tr>
          <tr>
            <td className="font-bold border-r border-b border-black px-1.5 py-0.5">GST No :</td>
            <td colSpan={3} className="border-b border-black px-1.5 py-0.5 font-semibold">{po.vendorGstNo}</td>
          </tr>
          <tr>
            <td className="font-bold border-r border-black px-1.5 py-0.5">State :</td>
            <td colSpan={3} className="px-1.5 py-0.5">{po.vendorState}</td>
          </tr>
        </tbody>
      </table>

      {/* 5. Products Table */}
      <table className="w-full border-x border-b border-black border-collapse text-[10.5px]">
        <thead>
          <tr className="bg-white font-bold text-center border-b border-black">
            <th className="w-10 border-r border-black py-1 px-1">Sr.<br />No.</th>
            <th className="border-r border-black py-1 px-2 text-center">Description</th>
            <th className="w-14 border-r border-black py-1 px-1">Qty</th>
            <th className="w-24 border-r border-black py-1 px-2 text-center">Rate</th>
            <th className="w-28 py-1 px-2 text-center">Total</th>
          </tr>
        </thead>
        <tbody>
          {po.items.map((item, idx) => (
            <tr key={item.id || idx} className="border-b border-black">
              <td className="text-center font-medium border-r border-black py-1.5 px-1 align-middle">
                {idx + 1}
              </td>
              <td className="border-r border-black py-1.5 px-2 font-normal leading-tight whitespace-pre-wrap align-middle">
                {item.description}
              </td>
              <td className="text-center font-bold border-r border-black py-1.5 px-1 align-middle">
                {item.qty}
              </td>
              <td className="text-right font-bold border-r border-black py-1.5 px-2 align-middle">
                {item.rate.toLocaleString('en-IN')}
              </td>
              <td className="text-right font-bold py-1.5 px-2 align-middle">
                {item.total.toLocaleString('en-IN')}
              </td>
            </tr>
          ))}

          {/* Summary Rows */}
          <tr className="border-b border-black">
            <td colSpan={4} className="text-right font-bold border-r border-black py-1 px-2">
              Total
            </td>
            <td className="text-right font-bold py-1 px-2">
              {po.subtotal.toFixed(2)}
            </td>
          </tr>
          <tr className="border-b border-black">
            <td colSpan={4} className="text-right font-bold border-r border-black py-1 px-2">
              {taxLabel}
            </td>
            <td className="text-right font-bold py-1 px-2">
              {po.taxAmount.toFixed(2)}
            </td>
          </tr>
          <tr className="border-b border-black">
            <td colSpan={4} className="text-right font-bold border-r border-black py-1 px-2">
              Round Off
            </td>
            <td className="text-right font-bold py-1 px-2">
              {po.roundOff.toFixed(2)}
            </td>
          </tr>
          <tr className="border-b border-black font-extrabold text-[11.5px]">
            <td colSpan={4} className="text-right border-r border-black py-1 px-2 uppercase">
              Total Value
            </td>
            <td className="text-right py-1 px-2 underline font-black text-[12px]">
              {po.grandTotal.toFixed(2)}
            </td>
          </tr>
        </tbody>
      </table>

      {/* 6. Amount in Words Box */}
      <div className="border-x border-b border-black p-1.5 font-bold text-[10.5px]">
        Amount In Words : <span className="font-semibold">{po.amountInWords || numberToWordsIndian(po.grandTotal)}</span>
      </div>

      {/* 7. Terms & Conditions Section */}
      <table className="w-full border-x border-b border-black border-collapse text-[10.5px]">
        <tbody>
          {/* Header Row: Full Width */}
          <tr>
            <td colSpan={3} className="font-bold border-b border-black px-1.5 py-0.5 align-middle bg-white">
              Terms &amp; Conditions:-
            </td>
          </tr>

          {/* Row 1: Payment Terms */}
          <tr>
            <td className="w-8 border-r border-black text-center font-bold p-1 border-b border-black align-middle">
              1
            </td>
            <td className="w-36 border-r border-black font-bold px-1.5 py-1 border-b border-black align-middle whitespace-nowrap">
              Payment Terms :-
            </td>
            <td className="p-0 border-b border-black leading-snug align-middle">
              {po.paymentTermsMilestones && po.paymentTermsMilestones.length > 0 ? (
                po.paymentTermsMilestones.map((m, idx) => (
                  <div key={idx} className={`px-1.5 py-0.5 ${idx !== po.paymentTermsMilestones!.length - 1 ? 'border-b border-black' : ''}`}>
                    {m.percentage > 0 && <span>{m.percentage}% </span>}
                    {m.condition}
                  </div>
                ))
              ) : (
                <>
                  <div className="px-1.5 py-0.5 border-b border-black">50% After accpetance PO.</div>
                  <div className="px-1.5 py-0.5">50% Against successful testing video before dispatch, and in case of faulty<br />components delivered vendor shall replace the components free of cost.</div>
                </>
              )}
            </td>
          </tr>

          {/* Row 2: Delivery / General Terms */}
          <tr>
            <td className="w-8 border-r border-black text-center font-bold p-1 align-middle">
              2
            </td>
            <td className="w-36 border-r border-black font-bold px-1.5 py-1 align-middle whitespace-nowrap">
              Terms &amp; Condition :-
            </td>
            <td className="px-1.5 py-0.5 leading-snug align-middle">
              {po.termsAndConditions && po.termsAndConditions.length > 0 ? (
                po.termsAndConditions.map((term, idx) => (
                  <div key={idx} className="mb-0.5 last:mb-0">
                    {term}
                  </div>
                ))
              ) : (
                <div>The Delivery at 506, Aarya Epoch, Nr. Vijay Cross Road, Opp. Passport Seva Kendra, Navrangpura,<br />Ahmedabad, Gujarat - 380009 Within 25 Days from the date of PO.</div>
              )}
            </td>
          </tr>
        </tbody>
      </table>

      {/* 8. Signatory & Stamp Box */}
      <div className="border-x border-b border-black grid grid-cols-[38%_62%] min-h-[105px] bg-white">

        {/* Bottom Left: Stamp Image (/po/mipl-stempt.png) */}
        <div className="flex items-center justify-center px-2 border-r border-black select-none">
          <div className="w-24 h-24 flex items-center justify-center">
            <img
              src="/po/mipl-stempt.png"
              alt="MIPL Stamp Seal"
              className="w-full h-full object-contain"
              onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
            />
          </div>
        </div>

        {/* Bottom Right: Signature Image + Managing Director */}
        <div className="text-center font-bold flex flex-col items-center justify-between px-2">
          {/* Managing Director Signature Image (/po/signature.png) */}
          <div className="flex-1 flex items-center justify-center w-full min-h-[40px]">
            <div className="h-16 w-32 flex items-center justify-center select-none">
              <img
                src="/po/signature.png"
                alt="Managing Director Signature"
                className="w-full h-full object-contain mx-auto"
                onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
              />
            </div>
          </div>
        </div>

      </div>

      {/* 9. Bottom Footer Jurisdiction */}
      <div className="border-x border-b border-black text-center font-bold text-[10.5px] py-1 bg-white uppercase tracking-wide">
        Subject To {settings.jurisdictionCity || 'Ahmedabad'} Jurisdiction
      </div>
    </div>
  );
};
