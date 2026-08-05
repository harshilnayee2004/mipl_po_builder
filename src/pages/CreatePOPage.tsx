import React, { useState, useEffect } from 'react';
import { 
  Plus, 
  Trash2, 
  Building2, 
  Package, 
  CreditCard, 
  FileText, 
  Paperclip, 
  ChevronDown, 
  ChevronUp, 
  Printer,
  Eye,
  LayoutGrid,
  Maximize2,
  FileCheck,
  UploadCloud,
  Check,
  Download,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Loader2
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { PurchaseOrder, POItem, PaymentMilestone, POAttachment } from '../types';
import { Button, Input, Select } from '../components/ui';
import { numberToWordsIndian } from '../utils/formatters';
import { PurchaseOrderDocument } from '../components/po/PurchaseOrderDocument';
import { exportPOToPDF, printPODocument } from '../utils/pdfExport';

interface CreatePOPageProps {
  onNavigate: (tab: string, extraId?: string) => void;
  onPreviewPO: (poId: string) => void;
  editPOId?: string | null;
}

export const CreatePOPage: React.FC<CreatePOPageProps> = ({ onNavigate, onPreviewPO, editPOId }) => {
  const { 
    purchaseOrders, 
    vendors, 
    products, 
    companySettings, 
    createPurchaseOrder, 
    updatePurchaseOrder, 
    generateNextPONumber,
    showToast 
  } = useApp();

  // Layout View Mode: 'split' | 'form' | 'preview'
  const [viewMode, setViewMode] = useState<'split' | 'form' | 'preview'>('split');
  const [zoomLevel, setZoomLevel] = useState<number>(95);
  const [isExportingPDF, setIsExportingPDF] = useState<boolean>(false);

  // Collapsible Sections State
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    general: true,
    party: true,
    products: true,
    payment: true,
    terms: true,
  });

  const toggleSection = (key: string) => {
    setOpenSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const expandAll = () => {
    setOpenSections({
      general: true,
      party: true,
      products: true,
      payment: true,
      terms: true,
    });
  };

  const collapseAll = () => {
    setOpenSections({
      general: false,
      party: false,
      products: false,
      payment: false,
      terms: false,
    });
  };

  // Form State matching the 1:1 PO document
  const [poNumber, setPoNumber] = useState<string>('MIPL/PO/2025-26/MINIROV/002');
  const [poDate, setPoDate] = useState<string>('2026-01-30');
  const [dateOfSupply, setDateOfSupply] = useState<string>('2026-02-24');
  const [reverseCharge, setReverseCharge] = useState<'Y' | 'N'>('N');
  const [companyState, setCompanyState] = useState<string>('Gujarat');
  const [companyStateCode, setCompanyStateCode] = useState<string>('24');
  const [panNo, setPanNo] = useState<string>('AAJCM0488L');
  const [companyFax, setCompanyFax] = useState<string>('079-27470714');
  const [companyPhone, setCompanyPhone] = useState<string>('079-27470712/13');
  const [companyEmail, setCompanyEmail] = useState<string>('info@miplsolns.com');

  // Party Details
  const [vendorId, setVendorId] = useState<string>('v-1');
  const [partyName, setPartyName] = useState<string>('INGENIUM DRIVES');
  const [contactPerson, setContactPerson] = useState<string>('');
  const [partyMobile, setPartyMobile] = useState<string>('7770048249');
  const [partyEmail, setPartyEmail] = useState<string>('ingeniumgbs@gmail.com');
  const [partyAddress, setPartyAddress] = useState<string>('PAP J 10/02, Opp. Sharp auto, MIDC Bhosari, Pune, Maharashtra. 411026');
  const [partyGstNo, setPartyGstNo] = useState<string>('27FSQPK8765M1ZI');
  const [partyState, setPartyState] = useState<string>('Maharashtra');

  // Items State (default matching screenshot)
  const [items, setItems] = useState<POItem[]>([
    {
      id: 'row-1',
      srNo: 1,
      description: 'S65_P216_6374 (210 rpm, 110Nm Torque, Planetary sensored BLDC geared Motor)',
      qty: 2,
      unit: 'Pcs',
      rate: 95800,
      taxPercent: 18,
      total: 191600
    },
    {
      id: 'row-2',
      srNo: 2,
      description: 'S44_P385_4260 (210 rpm, 80Nm Torque, Planetary sensored BLDC geared Motor)',
      qty: 5,
      unit: 'Pcs',
      rate: 37500,
      taxPercent: 18,
      total: 187500
    },
    {
      id: 'row-3',
      srNo: 3,
      description: 'Shipping charges',
      qty: 10,
      unit: 'Lot',
      rate: 120,
      taxPercent: 18,
      total: 1200
    }
  ]);

  // Payment Terms & Condition Fields
  const [paymentTermsText, setPaymentTermsText] = useState<string>(
    '50% After accpetance PO.\n50% Against successful testing video before dispatch, and in case of faulty components delivered vendor shall replace the components free of cost.'
  );

  const [deliveryTermsText, setDeliveryTermsText] = useState<string>(
    'The Delivery at 506, Aarya Epoch, Nr. Vijay Cross Road, Opp. Passport Seva Kendra, Navrangpura, Ahmedabad, Gujarat - 380009 Within 25 Days from the date of PO.'
  );

  const [jurisdictionCity, setJurisdictionCity] = useState<string>('Ahmedabad');

  // Pre-fill on edit mode
  useEffect(() => {
    if (editPOId) {
      const existing = purchaseOrders.find(p => p.id === editPOId);
      if (existing) {
        setPoNumber(existing.poNumber);
        setPoDate(existing.poDate);
        setDateOfSupply(existing.dateOfSupply);
        setVendorId(existing.vendorId);
        setReverseCharge(existing.reverseCharge);
        setCompanyState(existing.state || 'Gujarat');
        setCompanyStateCode(existing.stateCode || '24');
        setPanNo(existing.panNo || 'AAJCM0488L');
        setPartyName(existing.vendorName);
        setContactPerson(existing.contactPerson || '');
        setPartyMobile(existing.vendorPhone);
        setPartyEmail(existing.vendorEmail);
        setPartyAddress(existing.vendorAddress);
        setPartyGstNo(existing.vendorGstNo);
        setPartyState(existing.vendorState);
        setItems(existing.items);
        if (existing.termsAndConditions && existing.termsAndConditions.length > 0) {
          setDeliveryTermsText(existing.termsAndConditions.join('\n'));
        }
        return;
      }
    }
  }, [editPOId]);

  // When Vendor selector changes, auto-populate vendor details
  const handleVendorSelect = (selectedId: string) => {
    setVendorId(selectedId);
    const v = vendors.find(item => item.id === selectedId);
    if (v) {
      setPartyName(v.name);
      setContactPerson(v.contactPerson || '');
      setPartyMobile(v.phone || '');
      setPartyEmail(v.email || '');
      setPartyAddress(v.address || '');
      setPartyGstNo(v.gstin || '');
      setPartyState(v.state || '');
    }
  };

  // Calculations
  const subtotal = items.reduce((sum, item) => sum + (item.qty * item.rate), 0);
  const taxRate = 18;
  const taxAmount = Math.round(subtotal * (taxRate / 100));
  const rawGrandTotal = subtotal + taxAmount;
  const grandTotal = Math.round(rawGrandTotal);
  const roundOff = Number((grandTotal - rawGrandTotal).toFixed(2));
  const amountInWords = numberToWordsIndian(grandTotal);

  // Parse paymentTermsText into structured array for the document preview
  const paymentMilestonesFormatted = paymentTermsText.split('\n').filter(Boolean).map((line, idx) => ({
    id: `pm_${idx}`,
    percentage: 0,
    condition: line,
    dueDate: ''
  }));

  // Parse deliveryTermsText into terms array
  const termsFormatted = deliveryTermsText.split('\n').filter(Boolean);

  // Construct Live PO for real-time document preview
  const livePO: PurchaseOrder = {
    id: editPOId || 'preview_live',
    poNumber: poNumber || 'MIPL/PO/2025-26/MINIROV/002',
    poDate: poDate || '2026-01-30',
    dateOfSupply: dateOfSupply || '2026-02-24',
    reverseCharge: reverseCharge || 'N',
    state: companyState || 'Gujarat',
    stateCode: companyStateCode || '24',
    panNo: panNo || 'AAJCM0488L',
    fax: companyFax,
    phone: companyPhone,
    email: companyEmail,
    currency: 'INR',

    vendorId: vendorId || 'v-1',
    vendorName: partyName || 'INGENIUM DRIVES',
    contactPerson: contactPerson || '',
    vendorPhone: partyMobile || '',
    vendorEmail: partyEmail || '',
    vendorAddress: partyAddress || '',
    vendorGstNo: partyGstNo || '',
    vendorState: partyState || '',

    deliveryAddress: deliveryTermsText,
    billingAddress: '',

    items: items,
    subtotal: subtotal,
    taxRate: taxRate,
    taxAmount: taxAmount,
    roundOff: roundOff,
    grandTotal: grandTotal,
    amountInWords: amountInWords,

    paymentTermsMilestones: paymentMilestonesFormatted,
    termsAndConditions: termsFormatted,

    status: 'Draft',
    createdBy: 'Dhvanil Patel',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    attachments: []
  };

  // Dynamic Item changes
  const handleItemChange = (index: number, field: keyof POItem, value: any) => {
    const updated = [...items];
    const item = { ...updated[index], [field]: value };

    if (field === 'qty' || field === 'rate') {
      item.total = Number(item.qty || 0) * Number(item.rate || 0);
    }

    updated[index] = item;
    setItems(updated);
  };

  const handleSelectPresetProduct = (index: number, productId: string) => {
    const prod = products.find(p => p.id === productId);
    if (!prod) return;

    const updated = [...items];
    updated[index] = {
      ...updated[index],
      description: `${prod.code} - ${prod.name}`,
      unit: prod.unit,
      rate: prod.standardRate,
      taxPercent: prod.taxPercent,
      total: updated[index].qty * prod.standardRate
    };
    setItems(updated);
  };

  const handleAddItemRow = () => {
    setItems(prev => [
      ...prev,
      {
        id: 'row_' + Date.now(),
        srNo: prev.length + 1,
        description: '',
        qty: 1,
        unit: 'Pcs',
        rate: 0,
        taxPercent: 18,
        total: 0
      }
    ]);
  };

  const handleRemoveItemRow = (index: number) => {
    if (items.length <= 1) return;
    setItems(prev => prev.filter((_, i) => i !== index));
  };

  // Print Action
  const handlePrintDocument = () => {
    printPODocument('po-print-root');
  };

  // Export PDF Action
  const handleExportPDF = async () => {
    try {
      setIsExportingPDF(true);
      showToast('Generating Purchase Order PDF...', 'info');
      await exportPOToPDF(livePO, { ...companySettings, jurisdictionCity });
      showToast('PDF exported and downloaded successfully!', 'success');
    } catch (err) {
      console.error(err);
      showToast('Failed to export PDF. Opening print dialog instead...', 'error');
      printPODocument();
    } finally {
      setIsExportingPDF(false);
    }
  };

  // Save Handler
  const handleSubmitPO = (status: 'Draft' | 'Pending' | 'Approved') => {
    if (!partyName) {
      showToast('Please enter the party name.', 'error');
      return;
    }

    if (items.length === 0 || items.some(i => !i.description)) {
      showToast('Please enter descriptions for all item rows.', 'error');
      return;
    }

    const poPayload: Omit<PurchaseOrder, 'id' | 'createdAt' | 'updatedAt'> = {
      poNumber,
      poDate,
      dateOfSupply,
      reverseCharge,
      state: companyState,
      stateCode: companyStateCode,
      panNo,
      fax: companyFax,
      phone: companyPhone,
      email: companyEmail,
      currency: 'INR',

      vendorId: vendorId || 'v-1',
      vendorName: partyName,
      contactPerson,
      vendorPhone: partyMobile,
      vendorEmail: partyEmail,
      vendorAddress: partyAddress,
      vendorGstNo: partyGstNo,
      vendorState: partyState,

      deliveryAddress: deliveryTermsText,
      billingAddress: '',

      items,
      subtotal,
      taxRate,
      taxAmount,
      roundOff,
      grandTotal,
      amountInWords,

      paymentTermsMilestones: paymentMilestonesFormatted,
      termsAndConditions: termsFormatted,
      status,
      createdBy: 'Dhvanil Patel',
      attachments: []
    };

    if (editPOId) {
      updatePurchaseOrder(editPOId, poPayload);
      onPreviewPO(editPOId);
    } else {
      const created = createPurchaseOrder(poPayload);
      onPreviewPO(created.id);
    }
  };

  return (
    <div className="space-y-4 max-w-[1700px] mx-auto pb-12">
      {/* Top Header & View Actions Bar */}
      <div className="sticky top-0 z-20 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-3 bg-slate-50/95 backdrop-blur-md border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3 mb-5 shadow-2xs">
        <div>
          <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <span>PO Builder</span>
            {editPOId && (
              <span className="text-xs font-normal px-2 py-0.5 bg-blue-50 text-blue-700 rounded-md border border-blue-200">
                Editing PO #{poNumber}
              </span>
            )}
          </h1>
          <p className="text-xs text-slate-500">
            Split-view live form builder matching exact 1:1 document layout
          </p>
        </div>

        {/* Action Controls & Mode Switcher */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Segmented Layout Mode Switcher */}
          <div className="flex items-center bg-slate-200/70 p-1 rounded-lg border border-slate-200/80">
            <button
              onClick={() => setViewMode('split')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all ${
                viewMode === 'split' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <LayoutGrid className="w-3 h-3" />
              <span>Split</span>
            </button>
            <button
              onClick={() => setViewMode('form')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all ${
                viewMode === 'form' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Maximize2 className="w-3 h-3" />
              <span>Form</span>
            </button>
            <button
              onClick={() => setViewMode('preview')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all ${
                viewMode === 'preview' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Eye className="w-3 h-3" />
              <span>Preview</span>
            </button>
          </div>

          {/* Global Accordion Toggle */}
          {viewMode !== 'preview' && (
            <div className="flex items-center text-[11px] text-slate-500 bg-white rounded-lg border border-slate-200 px-2 py-1 shadow-2xs">
              <button onClick={expandAll} className="hover:text-slate-900 px-1 font-medium transition-colors">Expand All</button>
              <span className="text-slate-300">|</span>
              <button onClick={collapseAll} className="hover:text-slate-900 px-1 font-medium transition-colors">Collapse All</button>
            </div>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={() => handleSubmitPO('Draft')}
            className="text-xs h-8 border-slate-200 text-slate-700 font-medium"
          >
            Draft
          </Button>

          <Button
            size="sm"
            onClick={handleExportPDF}
            disabled={isExportingPDF}
            leftIcon={isExportingPDF ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5 text-blue-600" />}
            variant="outline"
            className="text-xs h-8 border-blue-300 text-blue-700 font-medium bg-blue-50 hover:bg-blue-100"
          >
            {isExportingPDF ? 'Preparing...' : 'Save as PDF'}
          </Button>

          <Button
            size="sm"
            onClick={handlePrintDocument}
            leftIcon={<Printer className="w-3.5 h-3.5 text-slate-600" />}
            variant="outline"
            className="text-xs h-8 border-slate-200 text-slate-700 font-medium"
          >
            Print
          </Button>

          <Button
            size="sm"
            onClick={() => handleSubmitPO('Approved')}
            className="text-xs h-8 bg-slate-900 hover:bg-slate-800 text-white font-medium shadow-2xs"
          >
            Save PO
          </Button>
        </div>
      </div>

      {/* Main Split View Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        
        {/* LEFT COLUMN: Editable Form matching PO Layout */}
        {(viewMode === 'split' || viewMode === 'form') && (
          <div className={`${viewMode === 'split' ? 'lg:col-span-6 xl:col-span-6' : 'lg:col-span-12'} space-y-3`}>
            
            {/* SECTION 1: PO Header & Core Details */}
            <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden shadow-2xs">
              <div 
                onClick={() => toggleSection('general')}
                className="flex items-center justify-between px-4 py-3 bg-slate-50/60 cursor-pointer select-none hover:bg-slate-100/50 transition-colors border-b border-slate-100"
              >
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-4 h-4 text-slate-500" />
                  <span className="text-xs font-semibold text-slate-900">1. PO Header & Core Info</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-slate-400 font-mono">{poNumber}</span>
                  {openSections.general ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />}
                </div>
              </div>

              {openSections.general && (
                <div className="p-4 space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      label="PO No :-"
                      value={poNumber}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPoNumber(e.target.value)}
                    />
                    <Input
                      type="date"
                      label="PO Date :-"
                      value={poDate}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPoDate(e.target.value)}
                    />
                    <Input
                      type="date"
                      label="Date Of Supply :"
                      value={dateOfSupply}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDateOfSupply(e.target.value)}
                    />
                    <Select
                      label="Reverse Charge (Y/N) :-"
                      value={reverseCharge}
                      onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setReverseCharge(e.target.value as 'Y' | 'N')}
                    >
                      <option value="N">N (No)</option>
                      <option value="Y">Y (Yes)</option>
                    </Select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-slate-100 pt-3">
                    <Input
                      label="State :-"
                      value={companyState}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCompanyState(e.target.value)}
                    />
                    <Input
                      label="Code :-"
                      value={companyStateCode}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCompanyStateCode(e.target.value)}
                    />
                    <Input
                      label="Pan No. :"
                      value={panNo}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPanNo(e.target.value)}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-slate-100 pt-3">
                    <Input
                      label="Fax :"
                      value={companyFax}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCompanyFax(e.target.value)}
                    />
                    <Input
                      label="(T) Phone :"
                      value={companyPhone}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCompanyPhone(e.target.value)}
                    />
                    <Input
                      label="E-Mail :"
                      value={companyEmail}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCompanyEmail(e.target.value)}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* SECTION 2: Name Of Party (Vendor Details) */}
            <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden shadow-2xs">
              <div 
                onClick={() => toggleSection('party')}
                className="flex items-center justify-between px-4 py-3 bg-slate-50/60 cursor-pointer select-none hover:bg-slate-100/50 transition-colors border-b border-slate-100"
              >
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-4 h-4 text-slate-500" />
                  <span className="text-xs font-semibold text-slate-900">2. Name Of Party (Supplier Details)</span>
                </div>
                {openSections.party ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />}
              </div>

              {openSections.party && (
                <div className="p-4 space-y-3 text-xs">
                  <div className="p-3 bg-slate-50/80 rounded-lg border border-slate-200/60 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-semibold text-slate-700">Choose Vendor Preset</label>
                      <button onClick={() => onNavigate('vendors')} className="text-[11px] text-blue-600 hover:underline">
                        + New Vendor
                      </button>
                    </div>
                    <Select
                      value={vendorId}
                      onChange={(e: React.ChangeEvent<HTMLSelectElement>) => handleVendorSelect(e.target.value)}
                      options={vendors.map(v => ({ value: v.id, label: `${v.name} (${v.code})` }))}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      label="Name :"
                      value={partyName}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPartyName(e.target.value)}
                    />
                    <Input
                      label="Contact Person :"
                      value={contactPerson}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setContactPerson(e.target.value)}
                    />
                    <Input
                      label="(M.) Phone :"
                      value={partyMobile}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPartyMobile(e.target.value)}
                    />
                    <Input
                      label="E-Mail :-"
                      value={partyEmail}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPartyEmail(e.target.value)}
                    />
                  </div>

                  <Input
                    label="Address :"
                    value={partyAddress}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPartyAddress(e.target.value)}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      label="GST No :"
                      value={partyGstNo}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPartyGstNo(e.target.value)}
                    />
                    <Input
                      label="State :"
                      value={partyState}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPartyState(e.target.value)}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* SECTION 3: Products Table */}
            <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden shadow-2xs">
              <div 
                onClick={() => toggleSection('products')}
                className="flex items-center justify-between px-4 py-3 bg-slate-50/60 cursor-pointer select-none hover:bg-slate-100/50 transition-colors border-b border-slate-100"
              >
                <div className="flex items-center gap-2.5">
                  <Package className="w-4 h-4 text-slate-500" />
                  <span className="text-xs font-semibold text-slate-900">3. Items & Pricing Table ({items.length})</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-900 font-mono">₹{grandTotal.toLocaleString('en-IN')}</span>
                  {openSections.products ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />}
                </div>
              </div>              {openSections.products && (
                <div className="p-4 space-y-4 text-xs">
                  
                  {/* Item Cards List — Responsive & Adaptable to Split View */}
                  <div className="space-y-3">
                    {items.map((item, idx) => (
                      <div 
                        key={item.id || idx} 
                        className="p-3 bg-slate-50/70 rounded-xl border border-slate-200/80 hover:border-slate-300 transition-all space-y-2.5 relative group"
                      >
                        {/* Item Card Top Bar */}
                        <div className="flex items-center justify-between gap-2 border-b border-slate-200/60 pb-2">
                          <div className="flex items-center gap-2">
                            <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center shadow-2xs">
                              {idx + 1}
                            </span>
                            <span className="text-xs font-semibold text-slate-800">Item #{idx + 1}</span>
                          </div>

                          <div className="flex items-center gap-2">
                            {/* Preset Dropdown */}
                            <div className="w-44 sm:w-56">
                              <Select
                                value=""
                                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => handleSelectPresetProduct(idx, e.target.value)}
                                className="h-8 text-[11px] bg-white border-slate-200"
                              >
                                <option value="">⚡ Catalog Preset...</option>
                                {products.map(p => (
                                  <option key={p.id} value={p.id}>{p.code} - {p.name}</option>
                                ))}
                              </Select>
                            </div>

                            {/* Remove Item Button */}
                            <button
                              onClick={() => handleRemoveItemRow(idx)}
                              disabled={items.length <= 1}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-400"
                              title="Delete Item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Item Card Body */}
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                          {/* Description */}
                          <div className="sm:col-span-7">
                            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                              Item Description / Specifications
                            </label>
                            <textarea
                              rows={2}
                              className="w-full text-xs p-2 border border-slate-200 rounded-lg bg-white leading-relaxed focus:ring-1 focus:ring-slate-400 focus:outline-none shadow-2xs"
                              value={item.description}
                              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => handleItemChange(idx, 'description', e.target.value)}
                              placeholder="Enter item name, specs, dimensions..."
                            />
                          </div>

                          {/* Qty & Rate */}
                          <div className="sm:col-span-5 grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                Qty
                              </label>
                              <Input
                                type="number"
                                min="1"
                                value={item.qty}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleItemChange(idx, 'qty', Number(e.target.value))}
                                className="h-8 text-xs font-semibold"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                                Rate (₹)
                              </label>
                              <Input
                                type="number"
                                min="0"
                                value={item.rate}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleItemChange(idx, 'rate', Number(e.target.value))}
                                className="h-8 text-xs font-semibold"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Item Card Footer */}
                        <div className="flex items-center justify-between pt-1 border-t border-slate-200/40 text-xs">
                          <span className="text-[11px] text-slate-400 font-mono">
                            Calculation: {item.qty} × ₹{item.rate.toLocaleString('en-IN')}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-slate-500 text-[11px] font-medium">Row Total:</span>
                            <span className="font-bold text-slate-900 bg-white px-2.5 py-0.5 rounded-md border border-slate-200 shadow-2xs font-mono text-xs">
                              ₹{(item.qty * item.rate).toLocaleString('en-IN')}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Table Actions & Totals Summary Box */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleAddItemRow}
                      leftIcon={<Plus className="w-3.5 h-3.5" />}
                      className="text-xs h-8 border-slate-200 text-slate-800 font-medium self-start sm:self-auto hover:bg-slate-50 shadow-2xs"
                    >
                      Add Item Row
                    </Button>

                    <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 w-full sm:w-72 space-y-2 text-xs">
                      <div className="flex justify-between text-slate-600">
                        <span>Total Subtotal:</span>
                        <span className="font-mono font-medium">₹{subtotal.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Add: GST @ 18%:</span>
                        <span className="font-mono font-medium">₹{taxAmount.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Round Off:</span>
                        <span className="font-mono font-medium">₹{roundOff.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200/80 pt-2 text-sm">
                        <span>Grand Total:</span>
                        <span className="font-mono text-slate-900">₹{grandTotal.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>

                </div>
              )}
            </div>

            {/* SECTION 4: Terms & Conditions Section */}
            <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden shadow-2xs">
              <div 
                onClick={() => toggleSection('terms')}
                className="flex items-center justify-between px-4 py-3 bg-slate-50/60 cursor-pointer select-none hover:bg-slate-100/50 transition-colors border-b border-slate-100"
              >
                <div className="flex items-center gap-2.5">
                  <FileText className="w-4 h-4 text-slate-500" />
                  <span className="text-xs font-semibold text-slate-900">4. Terms & Conditions Clauses</span>
                </div>
                {openSections.terms ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />}
              </div>

              {openSections.terms && (
                <div className="p-4 space-y-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      1. Payment Terms :-
                    </label>
                    <textarea
                      rows={3}
                      value={paymentTermsText}
                      onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setPaymentTermsText(e.target.value)}
                      className="w-full text-xs p-2 border border-slate-200 rounded bg-white font-mono leading-relaxed focus:ring-1 focus:ring-slate-400 focus:outline-none"
                      placeholder="Enter payment milestone terms..."
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      2. Terms & Condition :- (Delivery / Spec Terms)
                    </label>
                    <textarea
                      rows={3}
                      value={deliveryTermsText}
                      onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setDeliveryTermsText(e.target.value)}
                      className="w-full text-xs p-2 border border-slate-200 rounded bg-white font-mono leading-relaxed focus:ring-1 focus:ring-slate-400 focus:outline-none"
                      placeholder="Enter delivery location and timeline terms..."
                    />
                  </div>

                  <div className="pt-2 border-t border-slate-100">
                    <Input
                      label="Jurisdiction City :"
                      value={jurisdictionCity}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setJurisdictionCity(e.target.value)}
                      helperText="Rendered in bottom bar: 'Subject To {City} Jurisdiction'"
                    />
                  </div>
                </div>
              )}
            </div>

          </div>
        )}

        {/* RIGHT COLUMN: 1:1 Live Real-Time PO Preview */}
        {(viewMode === 'split' || viewMode === 'preview') && (
          <div className={`${viewMode === 'split' ? 'lg:col-span-6 xl:col-span-6' : 'lg:col-span-12'} sticky top-16 self-start`}>
            <div className="bg-slate-900 rounded-xl overflow-hidden shadow-lg border border-slate-800 flex flex-col max-h-[calc(100vh-5.5rem)]">
              {/* Dark Status Header with Zoom & Quick Actions */}
              <div className="px-3.5 py-2.5 bg-slate-900 text-white flex items-center justify-between no-print border-b border-slate-800 flex-shrink-0 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-xs font-medium text-slate-300">Live Document Preview</span>
                  <span className="text-[10px] text-slate-400 font-mono hidden sm:inline">({livePO.poNumber})</span>
                </div>

                {/* Zoom & Direct Action Controls */}
                <div className="flex items-center gap-1.5">
                  <div className="flex items-center bg-slate-800 rounded-md p-0.5 text-xs text-slate-300 border border-slate-700">
                    <button
                      onClick={() => setZoomLevel(prev => Math.max(50, prev - 10))}
                      title="Zoom Out"
                      className="p-1 hover:bg-slate-700 rounded transition-colors"
                    >
                      <ZoomOut className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => setZoomLevel(95)}
                      title="Reset Zoom (95%)"
                      className="px-1.5 font-mono text-[10px] hover:text-white transition-colors"
                    >
                      {zoomLevel}%
                    </button>
                    <button
                      onClick={() => setZoomLevel(prev => Math.min(150, prev + 10))}
                      title="Zoom In"
                      className="p-1 hover:bg-slate-700 rounded transition-colors"
                    >
                      <ZoomIn className="w-3 h-3" />
                    </button>
                  </div>

                  <button
                    onClick={handleExportPDF}
                    disabled={isExportingPDF}
                    title="Save as PDF (opens print dialog — select 'Save as PDF')"
                    className="flex items-center gap-1 text-[11px] bg-blue-600 hover:bg-blue-500 text-white px-2 py-1 rounded font-medium transition-colors disabled:opacity-50"
                  >
                    {isExportingPDF ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                    <span>{isExportingPDF ? '...' : 'Save PDF'}</span>
                  </button>

                  <button
                    onClick={handlePrintDocument}
                    title="Print Document"
                    className="flex items-center gap-1 text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-200 px-2 py-1 rounded font-medium border border-slate-700 transition-colors"
                  >
                    <Printer className="w-3 h-3" />
                    <span>Print</span>
                  </button>
                </div>
              </div>

              {/* Document Rendering Frame */}
              <div className="p-3 sm:p-5 bg-slate-900/90 overflow-y-auto overflow-x-auto flex-1 flex justify-center items-start">
                <div 
                  className="bg-white shadow-2xl border border-slate-300 rounded transition-transform duration-150 origin-top"
                  style={{ transform: `scale(${zoomLevel / 100})`, width: '820px', minWidth: '820px' }}
                >
                  <PurchaseOrderDocument po={livePO} settings={{ ...companySettings, jurisdictionCity }} id="po-print-root" />
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

export default CreatePOPage;
