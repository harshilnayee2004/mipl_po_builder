import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Trash2,
  Building2,
  Package,
  FileText,
  ChevronDown,
  ChevronUp,
  Eye,
  LayoutGrid,
  Maximize2,
  Download,
  ZoomIn,
  ZoomOut,
  Loader2,
  RotateCcw,
  UserCheck,
  X,
  Save,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { PurchaseOrder, POItem, POStatus } from '../types';
import { Input, Select, DatePicker, Textarea, ConfirmDialog } from '../components/ui';
import { formatCurrency, formatDate, numberToWordsIndian } from '../utils/formatters';
import { GST_RATE_OPTIONS, GST_STATE_OPTIONS, calculateTaxPreview, resolvePreviewTaxType, stateCodeForStateName } from '../utils/gst';
import { PurchaseOrderDocument } from '../components/po/PurchaseOrderDocument';
import { exportPOToPDF, printPODocument } from '../utils/pdfExport';
import { ReminderSetupDialog } from '../components/ReminderSetupDialog';

interface CreatePOPageProps {
  onNavigate: (tab: string, extraId?: string) => void;
  resetPOTrigger?: number;
  editingPoId?: string | null;
  onClearEditPO?: () => void;
  onSavedPO?: (po: PurchaseOrder) => void;
  onDirtyChange?: (dirty: boolean) => void;
}

export const CreatePOPage: React.FC<CreatePOPageProps> = ({
  onNavigate: _onNavigate,
  resetPOTrigger,
  editingPoId,
  onClearEditPO,
  onSavedPO,
  onDirtyChange
}) => {
  const {
    vendors,
    products,
    purchaseOrders,
    companySettings,
    projectOptions,
    createPurchaseOrder,
    updatePurchaseOrder,
    showToast
  } = useApp();

  // Layout View Mode: 'split' | 'form' | 'preview'
  const [viewMode, setViewMode] = useState<'split' | 'form' | 'preview'>('split');
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const docContentRef = useRef<HTMLDivElement>(null);
  const [documentHeight, setDocumentHeight] = useState<number>(1120);

  const [zoomLevel, setZoomLevel] = useState<number>(() => {
    const savedZoom = localStorage.getItem('po_preview_zoom');
    if (savedZoom) {
      const parsed = parseInt(savedZoom, 10);
      if (!isNaN(parsed) && parsed >= 40 && parsed <= 150) {
        return parsed;
      }
    }
    return 95;
  });

  const zoomLevelRef = useRef(zoomLevel);
  useEffect(() => {
    zoomLevelRef.current = zoomLevel;
    localStorage.setItem('po_preview_zoom', zoomLevel.toString());
  }, [zoomLevel]);

  const handleFitToWidth = useCallback(() => {
    if (previewContainerRef.current) {
      const containerWidth = previewContainerRef.current.clientWidth;
      const availableWidth = Math.max(containerWidth - 36, 200);
      const fit = Math.min(130, Math.max(45, Math.floor((availableWidth / 794) * 100)));
      setZoomLevel(fit);
    }
  }, []);

  // Measure document height dynamically
  useEffect(() => {
    if (!docContentRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === docContentRef.current) {
          setDocumentHeight(Math.max(entry.contentRect.height, 1000));
        }
      }
    });
    observer.observe(docContentRef.current);
    return () => observer.disconnect();
  }, []);

  // Auto-fit on first load in split mode if zoom would overflow
  useEffect(() => {
    const timer = setTimeout(() => {
      if (previewContainerRef.current && viewMode === 'split') {
        const containerWidth = previewContainerRef.current.clientWidth;
        if (containerWidth < 820 && (!localStorage.getItem('po_preview_zoom') || zoomLevelRef.current >= 90)) {
          handleFitToWidth();
        }
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [viewMode, handleFitToWidth]);

  const [isExportingPDF, setIsExportingPDF] = useState<boolean>(false);
  const [savingAction, setSavingAction] = useState<'draft' | 'finalise' | null>(null);
  const savingRef = useRef(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    vendorName?: string;
    vendorState?: string;
    vendorGstNo?: string;
    items?: string;
  }>({});
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [showReminderSetup, setShowReminderSetup] = useState<boolean>(false);
  const [showCompanyDetails, setShowCompanyDetails] = useState<boolean>(false);
  const [discardAction, setDiscardAction] = useState<'reset' | 'cancel-edit' | null>(null);

  const cleanSnapshotRef = useRef<string | null>(null);
  const markCleanPendingRef = useRef<boolean>(false);
  const loadedEditIdRef = useRef<string | null>(null);


  // Collapsible Sections State
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    general: true,
    party: true,
    products: true,
    terms: true,
  });

  const toggleSection = (key: string) => {
    setOpenSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // Form State matching the 1:1 PO document (in-memory, no localStorage autosave)
  const [poNumber, setPoNumber] = useState<string>('');
  const [poStatus, setPoStatus] = useState<POStatus>('Draft');
  const [projectId, setProjectId] = useState<string>('');
  const [projectCode, setProjectCode] = useState<string>('GEN');
  const [poDate, setPoDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [dateOfSupply, setDateOfSupply] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [reverseCharge, setReverseCharge] = useState<'Y' | 'N'>('N');
  const [companyState, setCompanyState] = useState<string>('Gujarat');
  const [companyStateCode, setCompanyStateCode] = useState<string>('24');
  const [panNo, setPanNo] = useState<string>('AAJCM0488L');
  const [companyFax, setCompanyFax] = useState<string>('079-27470714');
  const [companyPhone, setCompanyPhone] = useState<string>('079-27470712/13');
  const [companyEmail, setCompanyEmail] = useState<string>('info@miplsolns.com');

  // Party Details
  const [vendorId, setVendorId] = useState<string>('');
  const [partyName, setPartyName] = useState<string>('');
  const [contactPerson, setContactPerson] = useState<string>('');
  const [partyMobile, setPartyMobile] = useState<string>('');
  const [partyEmail, setPartyEmail] = useState<string>('');
  const [partyAddress, setPartyAddress] = useState<string>('');
  const [partyGstNo, setPartyGstNo] = useState<string>('');
  const [partyState, setPartyState] = useState<string>('');

  // Items State
  const [items, setItems] = useState<POItem[]>([
    {
      id: 'row-1',
      srNo: 1,
      description: '',
      qty: 1,
      unit: 'Pcs',
      rate: 0,
      taxPercent: 18,
      total: 0
    }
  ]);

  // Payment Terms & Condition Fields (Phase 6B fix 4: separate payment & delivery defaults)
  const [paymentTermsText, setPaymentTermsText] = useState<string>(
    () =>
      companySettings.defaultPaymentTerms?.trim() ||
      '50% After accpetance PO.\n50% Against successful testing video before dispatch, and in case of faulty components delivered vendor shall replace the components free of cost.'
  );

  const [deliveryTermsText, setDeliveryTermsText] = useState<string>(
    () =>
      companySettings.defaultDeliveryTerms?.trim() ||
      'The Delivery at 506, Aarya Epoch, Nr. Vijay Cross Road, Opp. Passport Seva Kendra, Navrangpura, Ahmedabad, Gujarat - 380009 Within 25 Days from the date of PO.'
  );

  const syncedSettingsAtRef = useRef<string | null>(null);

  const [jurisdictionCity, setJurisdictionCity] = useState<string>('Ahmedabad');

  // When editingPoId changes, populate form fields with existing PO data
  useEffect(() => {
    if (!editingPoId) {
      loadedEditIdRef.current = null;
      return;
    }

    if (loadedEditIdRef.current === editingPoId) {
      return;
    }

    const target = purchaseOrders.find(p => p.id === editingPoId);
    if (target) {
      loadedEditIdRef.current = editingPoId;
      markCleanPendingRef.current = true;

      setPoNumber(target.poNumber);
      setPoStatus(target.status);
      setProjectId(target.projectId || '');
      setProjectCode(target.projectCode || 'GEN');
      setPoDate(target.poDate);
      setDateOfSupply(target.dateOfSupply);
      setReverseCharge(target.reverseCharge);
      setCompanyState(target.state || 'Gujarat');
      setCompanyStateCode(target.stateCode || '24');
      setPanNo(target.panNo || 'AAJCM0488L');
      setCompanyFax(target.fax || '079-27470714');
      setCompanyPhone(target.phone || '079-27470712/13');
      setCompanyEmail(target.email || 'info@miplsolns.com');

      setVendorId(target.vendorId || '');
      setPartyName(target.vendorName || '');
      setContactPerson(target.contactPerson || '');
      setPartyMobile(target.vendorPhone || '');
      setPartyEmail(target.vendorEmail || '');
      setPartyAddress(target.vendorAddress || '');
      setPartyGstNo(target.vendorGstNo || '');
      setPartyState(target.vendorState || '');

      if (target.items && target.items.length > 0) {
        setItems(target.items);
      }

      if (target.paymentTermsMilestones && target.paymentTermsMilestones.length > 0) {
        setPaymentTermsText(target.paymentTermsMilestones.map(m => m.condition).join('\n'));
      }

      if (target.termsAndConditions && target.termsAndConditions.length > 0) {
        setDeliveryTermsText(target.termsAndConditions.join('\n'));
      }

      showToast(`Editing Purchase Order ${target.poNumber}`, 'info');
    }
  }, [editingPoId, purchaseOrders, showToast]);

  // Calculations — Phase 5 step 3: per-line GST rates with a live
  // CGST+SGST (intra-state) or IGST (inter-state) preview. The server
  // recomputes the authoritative split at finalise.
  const { taxType: previewTaxType, vendorStateCode: previewVendorStateCode } = resolvePreviewTaxType({
    companyState: companyState || 'Gujarat',
    companyStateCode: companyStateCode || companySettings.stateCode || '24',
    vendorState: partyState,
    vendorGstin: partyGstNo,
  });
  const taxPreview = calculateTaxPreview(items, previewTaxType);
  const subtotal = taxPreview.subtotal;
  const taxRate = taxPreview.taxRate;
  const taxAmount = taxPreview.taxAmount;
  const cgstAmount = taxPreview.cgstAmount;
  const sgstAmount = taxPreview.sgstAmount;
  const igstAmount = taxPreview.igstAmount;
  const rawGrandTotal = subtotal + taxAmount;
  const grandTotal = Math.round(rawGrandTotal);
  const roundOff = Number((grandTotal - rawGrandTotal).toFixed(2));
  const amountInWords = numberToWordsIndian(grandTotal);

  // Parse paymentTermsText into structured array for document preview
  const paymentMilestonesFormatted = paymentTermsText.split('\n').filter(Boolean).map((line, idx) => ({
    id: `pm_${idx}`,
    percentage: 0,
    condition: line,
    dueDate: ''
  }));

  // Parse deliveryTermsText into terms array
  const termsFormatted = deliveryTermsText.split('\n').filter(Boolean);

  // Track dirty state against clean baseline (initial load, reset, edit load, or last save)
  const formSnapshot = JSON.stringify({
    poNumber,
    projectId,
    projectCode,
    poDate,
    dateOfSupply,
    reverseCharge,
    companyState,
    companyStateCode,
    panNo,
    companyFax,
    companyPhone,
    companyEmail,
    vendorId,
    partyName,
    contactPerson,
    partyMobile,
    partyEmail,
    partyAddress,
    partyGstNo,
    partyState,
    items,
    paymentTermsText,
    deliveryTermsText,
    jurisdictionCity,
  });

  useEffect(() => {
    if (cleanSnapshotRef.current === null || markCleanPendingRef.current) {
      cleanSnapshotRef.current = formSnapshot;
      markCleanPendingRef.current = false;
    }
    const dirty = formSnapshot !== cleanSnapshotRef.current;
    setIsDirty(dirty);
    onDirtyChange?.(dirty);
  }, [formSnapshot, onDirtyChange]);

  useEffect(() => {
    if (editingPoId || !companySettings.updatedAt) return;
    if (syncedSettingsAtRef.current === companySettings.updatedAt) return;
    if (cleanSnapshotRef.current !== null && formSnapshot !== cleanSnapshotRef.current) return;
    syncedSettingsAtRef.current = companySettings.updatedAt;
    markCleanPendingRef.current = true;
    setPaymentTermsText(
      companySettings.defaultPaymentTerms?.trim() ||
        '50% After accpetance PO.\n50% Against successful testing video before dispatch, and in case of faulty components delivered vendor shall replace the components free of cost.'
    );
    setDeliveryTermsText(
      companySettings.defaultDeliveryTerms?.trim() ||
        'The Delivery at 506, Aarya Epoch, Nr. Vijay Cross Road, Opp. Passport Seva Kendra, Navrangpura, Ahmedabad, Gujarat - 380009 Within 25 Days from the date of PO.'
    );
    setJurisdictionCity(companySettings.jurisdictionCity || 'Ahmedabad');
  }, [
    editingPoId,
    companySettings.updatedAt,
    companySettings.defaultPaymentTerms,
    companySettings.defaultDeliveryTerms,
    companySettings.jurisdictionCity,
    formSnapshot,
  ]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // Explicit Save PO to Database (Draft or Approved/Finalised)
  const handleSavePO = async (targetStatus: Extract<POStatus, 'Draft' | 'Approved'>): Promise<PurchaseOrder | null> => {
    if (savingRef.current) return null;
    setFormError(null);
    setFieldErrors({});

    if (!partyName.trim()) {
      const msg = 'Vendor / Party Name is required before saving.';
      setFieldErrors({ vendorName: msg });
      setFormError(msg);
      setOpenSections((prev) => ({ ...prev, party: true }));
      showToast(msg, 'warning');
      return null;
    }

    if (targetStatus === 'Approved' && !partyState.trim() && !partyGstNo.trim()) {
      const msg = 'Vendor state is required to finalise: GST treatment (CGST/SGST or IGST) cannot be determined without it.';
      setFieldErrors({ vendorState: msg });
      setFormError(msg);
      setOpenSections((prev) => ({ ...prev, party: true }));
      showToast(msg, 'warning');
      return null;
    }

    const sanitizedItems = items
      .map((item, idx) => ({
        ...item,
        srNo: idx + 1,
        description: item.description.trim(),
      }))
      .filter((item) => item.description.length > 0);

    if (sanitizedItems.length === 0) {
      const msg = 'Please enter a description for at least one line item before saving.';
      setFieldErrors({ items: msg });
      setFormError(msg);
      setOpenSections((prev) => ({ ...prev, products: true }));
      showToast(msg, 'warning');
      return null;
    }

    const actionKind = targetStatus === 'Draft' ? 'draft' : 'finalise';
    savingRef.current = true;
    setSavingAction(actionKind);

    try {
      const existing = editingPoId ? purchaseOrders.find((p) => p.id === editingPoId) : undefined;
      const resolvedVendorId = vendors.some((v) => v.id === vendorId) ? vendorId : '';

      const basePayload = {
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
        projectId: projectId || undefined,
        projectCode: projectCode || 'GEN',
        vendorId: resolvedVendorId,
        vendorName: partyName.trim(),
        contactPerson: contactPerson.trim(),
        vendorPhone: partyMobile.trim(),
        vendorEmail: partyEmail.trim(),
        vendorAddress: partyAddress.trim(),
        vendorGstNo: partyGstNo.trim(),
        vendorState: partyState.trim(),
        deliveryAddress: deliveryTermsText,
        billingAddress: '',
        items: sanitizedItems,
        subtotal,
        taxRate,
        taxAmount,
        roundOff,
        grandTotal,
        amountInWords,
        paymentTermsMilestones: paymentMilestonesFormatted,
        termsAndConditions: termsFormatted,
        status: targetStatus,
      };

      let saved: PurchaseOrder;
      if (existing) {
        saved = await updatePurchaseOrder(existing.id, basePayload);
        setPoNumber(saved.poNumber);
        setPoStatus(saved.status);
        setProjectId(saved.projectId || '');
        setProjectCode(saved.projectCode || 'GEN');
      } else {
        saved = await createPurchaseOrder({
          ...basePayload,
          // PO number is strictly assigned on the server (TMP/PO/... for Draft, MIPL/PO/... on finalise)
          poNumber: '',
          createdBy: '',
          attachments: [],
        });
        setPoNumber(saved.poNumber);
        setPoStatus(saved.status);
        setProjectId(saved.projectId || '');
        setProjectCode(saved.projectCode || 'GEN');
        loadedEditIdRef.current = saved.id;
        onSavedPO?.(saved);
      }

      markCleanPendingRef.current = true;
      setIsDirty(false);
      onDirtyChange?.(false);
      return saved;
    } catch (err: any) {
      const msg = err?.message || 'Failed to save Purchase Order';
      const lower = msg.toLowerCase();
      setFormError(msg);
      const nextFields: { vendorName?: string; vendorState?: string; vendorGstNo?: string; items?: string } = {};
      if (lower.includes('gstin') || lower.includes('gst')) {
        nextFields.vendorGstNo = msg;
        setOpenSections((prev) => ({ ...prev, party: true }));
      }
      if (lower.includes('state') && !lower.includes('gstin')) {
        nextFields.vendorState = msg;
        setOpenSections((prev) => ({ ...prev, party: true }));
      }
      if (lower.includes('vendor')) {
        nextFields.vendorName = msg;
        setOpenSections((prev) => ({ ...prev, party: true }));
      }
      if (lower.includes('item') || lower.includes('qty') || lower.includes('rate')) {
        nextFields.items = msg;
        setOpenSections((prev) => ({ ...prev, products: true }));
      }
      setFieldErrors(nextFields);
      return null;
    } finally {
      savingRef.current = false;
      setSavingAction(null);
    }
  };

  const isDraftOrTemp =
    !editingPoId ||
    poStatus === 'Draft' ||
    !poNumber ||
    poNumber.startsWith('TMP/PO/');

  // Phase 4 fix A: once goods have been received against this PO, its lines
  // (and, on the server, project/vendor) are locked. The server also rejects
  // such edits with 409; here we disable line editing and explain why.
  const editingPO = editingPoId ? purchaseOrders.find((p) => p.id === editingPoId) : undefined;
  const isLockedAfterReceipt =
    !!editingPoId &&
    ((editingPO?.goodsReceipts?.length ?? 0) > 0 ||
      poStatus === 'Partially Received' ||
      poStatus === 'Received');

  // Construct Live PO for real-time document preview
  const livePO: PurchaseOrder = {
    id: 'preview_live',
    poNumber: isDraftOrTemp ? 'Assigned on finalise' : poNumber,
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

    items: items.map((item, idx) => ({
      ...item,
      total: taxPreview.lines[idx]?.total ?? item.qty * item.rate,
      cgstAmount: taxPreview.lines[idx]?.cgstAmount ?? 0,
      sgstAmount: taxPreview.lines[idx]?.sgstAmount ?? 0,
      igstAmount: taxPreview.lines[idx]?.igstAmount ?? 0,
      taxAmount: taxPreview.lines[idx]?.taxAmount ?? 0,
    })),
    subtotal: subtotal,
    taxRate: taxRate,
    taxAmount: taxAmount,
    cgstAmount: cgstAmount,
    sgstAmount: sgstAmount,
    igstAmount: igstAmount,
    taxType: previewTaxType,
    vendorStateCode: previewVendorStateCode,
    gstSplitStored: true,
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
    if (isLockedAfterReceipt) return;
    const updated = [...items];
    const item = { ...updated[index], [field]: value };

    if (field === 'qty' || field === 'rate') {
      item.total = Number(item.qty || 0) * Number(item.rate || 0);
    }

    updated[index] = item;
    setItems(updated);
  };

  // Phase 6B step 3: picking a product auto-fills the line (all still editable)
  const handleSelectPresetProduct = (index: number, productId: string) => {
    if (isLockedAfterReceipt) return;
    const prod = products.find(p => p.id === productId);
    if (!prod) return;

    const updated = [...items];
    updated[index] = {
      ...updated[index],
      productId: prod.id,
      description: prod.description?.trim() ? `${prod.name}: ${prod.description.trim()}` : prod.name,
      hsnCode: prod.hsnCode || '',
      unit: prod.unit,
      rate: prod.standardRate,
      taxPercent: prod.taxPercent,
      total: updated[index].qty * prod.standardRate
    };
    setItems(updated);
    showToast(`Added catalog product: ${prod.name}`, 'info');
  };

  const handleAddItemRow = () => {
    if (isLockedAfterReceipt) return;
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
    if (isLockedAfterReceipt) return;
    if (items.length <= 1) return;
    setItems(prev => prev.filter((_, i) => i !== index));
  };

  // Export PDF Action (uses current live preview; explicit Save buttons handle persistence)
  const handleExportPDF = async () => {
    try {
      setIsExportingPDF(true);
      showToast('Generating Purchase Order PDF...', 'info');
      await exportPOToPDF(livePO, { ...companySettings, jurisdictionCity });
      showToast('PDF exported and downloaded successfully!', 'success');
      setShowReminderSetup(true);
    } catch (err) {
      console.error(err);
      showToast('Failed to export PDF. Opening print dialog instead...', 'error');
      printPODocument();
    } finally {
      setIsExportingPDF(false);
    }
  };

  const handleCreateNewPO = useCallback(() => {
    loadedEditIdRef.current = null;
    markCleanPendingRef.current = true;
    const today = new Date().toISOString().split('T')[0];
    setPoNumber('');
    setPoStatus('Draft');
    setProjectId('');
    setProjectCode('GEN');
    setPoDate(today);
    setDateOfSupply(today);
    setReverseCharge('N');
    setCompanyState('Gujarat');
    setCompanyStateCode('24');
    setPanNo('AAJCM0488L');
    setCompanyFax('079-27470714');
    setCompanyPhone('079-27470712/13');
    setCompanyEmail('info@miplsolns.com');

    setVendorId('');
    setPartyName('');
    setContactPerson('');
    setPartyMobile('');
    setPartyEmail('');
    setPartyAddress('');
    setPartyGstNo('');
    setPartyState('');

    setItems([
      {
        id: 'row-' + Date.now(),
        srNo: 1,
        description: '',
        qty: 1,
        unit: 'Pcs',
        rate: 0,
        taxPercent: 18,
        total: 0
      }
    ]);
    // Phase 6B fix 4: read separate payment & delivery default terms from settings
    setPaymentTermsText(
      companySettings.defaultPaymentTerms?.trim() ||
        '50% After accpetance PO.\n50% Against successful testing video before dispatch, and in case of faulty components delivered vendor shall replace the components free of cost.'
    );
    setDeliveryTermsText(
      companySettings.defaultDeliveryTerms?.trim() ||
        'The Delivery at 506, Aarya Epoch, Nr. Vijay Cross Road, Opp. Passport Seva Kendra, Navrangpura, Ahmedabad, Gujarat - 380009 Within 25 Days from the date of PO.'
    );
    setJurisdictionCity(companySettings.jurisdictionCity || 'Ahmedabad');

    showToast('Started new blank Purchase Order', 'info');
  }, [showToast, companySettings]);

  useEffect(() => {
    if (resetPOTrigger && resetPOTrigger > 0) {
      handleCreateNewPO();
    }
  }, [resetPOTrigger, handleCreateNewPO]);

  return (
    <div className="space-y-4 max-w-[1700px] mx-auto pb-12 font-sans text-slate-900 antialiased">

      {/* TOP HEADER & ACTION TOOLBAR - Ultra Minimalist Light Workspace */}
      <header className="sticky top-0 z-30 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-2.5 bg-white/90 backdrop-blur-md border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3 shadow-2xs">

        {/* Left Side: Title & Document Status */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-sm font-semibold text-slate-900 tracking-tight">Purchase Order</h1>
          <span className="font-mono text-xs text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200/60">
            {isDraftOrTemp ? (poNumber || 'Assigned on finalise') : poNumber}
          </span>
          {isDirty && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              Unsaved changes
            </span>
          )}
        </div>

        {/* Right Side: Minimal Action Controls */}
        <div className="flex items-center gap-2 flex-wrap">

          {/* New Draft Reset */}
          <button
            type="button"
            onClick={() => {
              if (isDirty) {
                setDiscardAction('reset');
                return;
              }
              if (editingPoId) {
                onClearEditPO?.();
              }
              handleCreateNewPO();
            }}
            title="Create New Blank PO"
            className="flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          {/* Segmented View Switcher */}
          <div className="flex items-center bg-slate-100 p-0.5 rounded-md border border-slate-200/60">
            <button
              onClick={() => setViewMode('split')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition-all ${viewMode === 'split'
                ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                : 'text-slate-500 hover:text-slate-800'
                }`}
            >
              <LayoutGrid className="w-3 h-3" />
              <span>Split</span>
            </button>
            <button
              onClick={() => setViewMode('form')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition-all ${viewMode === 'form'
                ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                : 'text-slate-700 hover:text-slate-900'
                }`}
            >
              <Maximize2 className="w-3 h-3" />
              <span>Builder</span>
            </button>
            <button
              onClick={() => setViewMode('preview')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition-all ${viewMode === 'preview'
                ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                : 'text-slate-700 hover:text-slate-900'
                }`}
            >
              <Eye className="w-3 h-3" />
              <span>Preview</span>
            </button>
          </div>

          {/* Explicit Save Actions */}
          <button
            type="button"
            onClick={() => handleSavePO('Draft')}
            disabled={savingAction !== null}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 active:bg-slate-100 transition-all disabled:opacity-50"
          >
            {savingAction === 'draft' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5 text-slate-600" />
            )}
            <span>{savingAction === 'draft' ? 'Saving...' : 'Save Draft'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSavePO('Approved')}
            disabled={savingAction !== null}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 transition-all disabled:opacity-50 shadow-2xs"
          >
            {savingAction === 'finalise' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            <span>{savingAction === 'finalise' ? 'Saving...' : 'Save & Finalise'}</span>
          </button>

          {/* Export PDF */}
          <button
            onClick={handleExportPDF}
            disabled={isExportingPDF}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 active:bg-slate-950 transition-all disabled:opacity-50"
          >
            {isExportingPDF ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>{isExportingPDF ? 'Exporting...' : 'Export PDF'}</span>
          </button>
        </div>
      </header>

      {/* Editing PO Banner if currently in edit mode */}
      {editingPoId && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 px-4 flex items-center justify-between text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <span className="font-bold font-mono bg-amber-200/80 px-2 py-0.5 rounded text-amber-900">{poNumber}</span>
            <span>You are currently editing an existing Purchase Order record.</span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (isDirty) {
                setDiscardAction('cancel-edit');
                return;
              }
              onClearEditPO?.();
              handleCreateNewPO();
            }}
            className="flex items-center gap-1 text-amber-700 hover:text-amber-950 font-semibold hover:underline"
          >
            <X className="w-3.5 h-3.5" />
            <span>Cancel Editing</span>
          </button>
        </div>
      )}

      {formError && (
        <div role="alert" className="bg-rose-50 border border-rose-200 rounded-lg p-3 px-4 text-xs text-rose-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
          <button type="button" onClick={() => setFormError(null)} className="text-rose-600 hover:text-rose-800 text-[11px] font-medium">
            Dismiss
          </button>
        </div>
      )}

      {/* MAIN SPLIT WORKSPACE GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">

        {/* LEFT COLUMN: Clean Minimalist Document Builder */}
        {(viewMode === 'split' || viewMode === 'form') && (
          <div className={`${viewMode === 'split' ? 'lg:col-span-6 xl:col-span-6' : 'lg:col-span-12'} space-y-3`}>

            {/* SECTION 1: PO Header & Core Details */}
            <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden shadow-2xs">

              {/* Accordion Bar */}
              <div
                onClick={() => toggleSection('general')}
                className="flex items-center justify-between px-4 py-3 bg-white hover:bg-slate-50/60 cursor-pointer select-none border-b border-slate-100 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-slate-400" />
                  <span className="text-xs font-semibold text-slate-900">PO Header & Core Info</span>
                </div>

                <div className="flex items-center gap-2">
                  {!openSections.general && (
                    <span className="text-[11px] text-slate-400 font-mono">
                      {poNumber || 'Draft'} • {formatDate(poDate)}
                    </span>
                  )}
                  {openSections.general ? (
                    <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </div>
              </div>

              {/* Accordion Content */}
              <AnimatePresence initial={false}>
                {openSections.general && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="overflow-hidden"
                  >
                    <div className="p-4 space-y-3 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            PO No :-
                          </label>
                          <input
                            type="text"
                            readOnly
                            value={isDraftOrTemp ? 'Assigned on finalise' : poNumber}
                            title="PO numbers are assigned on the server upon Save & Finalise"
                            className={`w-full text-xs font-mono font-semibold border border-slate-200 rounded-md px-2.5 py-1.5 focus:outline-none shadow-2xs ${
                              isDraftOrTemp
                                ? 'bg-slate-50 text-slate-500 cursor-not-allowed'
                                : 'bg-slate-50 text-slate-900'
                            }`}
                          />
                          {isDraftOrTemp && poNumber && (
                            <p className="mt-1 text-[10px] font-mono text-slate-400">
                              Draft ID: {poNumber}
                            </p>
                          )}
                        </div>

                        <div>
                          <label htmlFor="po-project-series" className="block text-[11px] font-medium text-slate-500 mb-1">
                            Project Series (PO # Code)
                          </label>
                          <Select
                            aria-label="Project Series (PO # Code)"
                            value={projectId || ''}
                            disabled={!isDraftOrTemp}
                            onChange={(e) => {
                              const val = e.target.value;
                              setProjectId(val);
                              const matched = projectOptions.find((p) => p.id === val);
                              setProjectCode(matched ? matched.code : 'GEN');
                            }}
                            options={[
                              { label: 'GEN — General (No Project)', value: '' },
                              ...projectOptions.map((p) => ({
                                label: `${p.code} — ${p.name}`,
                                value: p.id,
                              })),
                            ]}
                            className="h-8 text-xs bg-white border-slate-200"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            PO Date <span className="text-rose-600">*</span>
                          </label>
                          <DatePicker
                            value={poDate}
                            onChange={(val) => setPoDate(val)}
                            placeholder="Select PO Date"
                            className="h-8 text-xs bg-white border-slate-200"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            Date Of Supply
                          </label>
                          <DatePicker
                            value={dateOfSupply}
                            onChange={(val) => setDateOfSupply(val)}
                            placeholder="Select Supply Date"
                            className="h-8 text-xs bg-white border-slate-200"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            Reverse Charge (Y/N) :-
                          </label>
                          <Select
                            aria-label="Reverse Charge (Y/N)"
                            value={reverseCharge}
                            onValueChange={(val) => setReverseCharge(val as 'Y' | 'N')}
                            options={[
                              { value: 'N', label: 'N (No)' },
                              { value: 'Y', label: 'Y (Yes)' }
                            ]}
                            className="h-8 text-xs bg-white border-slate-200"
                          />
                        </div>
                      </div>

                      {/* Internal Details Sub-Toggle */}
                      <div className="pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => setShowCompanyDetails(!showCompanyDetails)}
                          className="text-[11px] text-slate-600 hover:text-slate-900 flex items-center gap-1 transition-colors"
                        >
                          <span>{showCompanyDetails ? 'Hide' : 'Show'} Internal Tax & Contact Meta</span>
                        </button>

                        {showCompanyDetails && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700 mb-1">State :-</label>
                              <select
                                value={companyState}
                                onChange={(e) => {
                                  setCompanyState(e.target.value);
                                  const code = stateCodeForStateName(e.target.value);
                                  if (code) setCompanyStateCode(code);
                                }}
                                className="w-full h-8 text-xs bg-white border border-slate-200 rounded-md px-2 shadow-2xs"
                              >
                                {GST_STATE_OPTIONS.map((s) => (
                                  <option key={s.code} value={s.name}>{s.name}</option>
                                ))}
                              </select>
                            </div>
                            <Input
                              label="Code :-"
                              value={companyStateCode}
                              onChange={(e) => setCompanyStateCode(e.target.value)}
                              className="text-xs"
                            />
                            <Input
                              label="Pan No. :"
                              value={panNo}
                              onChange={(e) => setPanNo(e.target.value)}
                              className="text-xs font-mono uppercase"
                            />
                            <Input
                              label="Fax :"
                              value={companyFax}
                              onChange={(e) => setCompanyFax(e.target.value)}
                              className="text-xs"
                            />
                            <Input
                              label="(T) Phone :"
                              value={companyPhone}
                              onChange={(e) => setCompanyPhone(e.target.value)}
                              className="text-xs"
                            />
                            <Input
                              label="E-Mail :"
                              value={companyEmail}
                              onChange={(e) => setCompanyEmail(e.target.value)}
                              className="text-xs"
                            />
                          </div>
                        )}
                      </div>

                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* SECTION 2: Supplier / Name of Party */}
            <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden shadow-2xs">

              {/* Accordion Bar */}
              <div
                onClick={() => toggleSection('party')}
                className="flex items-center justify-between px-4 py-3 bg-white hover:bg-slate-50/60 cursor-pointer select-none border-b border-slate-100 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-slate-400" />
                  <span className="text-xs font-semibold text-slate-900">Name Of Party (Supplier Details)</span>
                </div>

                <div className="flex items-center gap-2">
                  {!openSections.party && (
                    <span className="text-[11px] text-slate-400 font-mono">
                      {partyName} {partyGstNo ? `• GST: ${partyGstNo}` : ''}
                    </span>
                  )}
                  {openSections.party ? (
                    <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </div>
              </div>

              {/* Accordion Content */}
              <AnimatePresence initial={false}>
                {openSections.party && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="overflow-hidden"
                  >
                    <div className="p-4 space-y-3 text-xs">

                      <div>
                        <label htmlFor="po-vendor-picker" className="block text-[11px] font-medium text-slate-500 mb-1">
                          Select Active Vendor (Auto-fill)
                        </label>
                        <select
                          id="po-vendor-picker"
                          value={vendorId}
                          onChange={(e) => {
                            const selectedId = e.target.value;
                            setVendorId(selectedId);
                            const v = vendors.find((item) => item.id === selectedId);
                            if (v) {
                              setPartyName(v.name);
                              setContactPerson(v.contactPerson || '');
                              setPartyMobile(v.phone || '');
                              setPartyEmail(v.email || '');
                              setPartyAddress(v.address || '');
                              setPartyGstNo(v.gstin || '');
                              setPartyState(v.state || '');
                              setFieldErrors((p) => ({
                                ...p,
                                vendorName: undefined,
                                vendorState: undefined,
                                vendorGstNo: undefined,
                              }));
                            }
                          }}
                          className="w-full h-8 text-xs bg-white text-slate-900 border border-slate-200 rounded-md px-2 shadow-2xs"
                        >
                          <option value="">Custom / Match by GSTIN…</option>
                          {vendors
                            .filter((v) => v.status !== 'Inactive')
                            .map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.name}
                                {v.gstin ? ` (${v.gstin})` : ''}
                              </option>
                            ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            Name <span className="text-rose-600">*</span>
                          </label>
                          <input
                            type="text"
                            value={partyName}
                            onChange={(e) => {
                              setPartyName(e.target.value);
                              if (fieldErrors.vendorName) setFieldErrors((p) => ({ ...p, vendorName: undefined }));
                            }}
                            placeholder="Vendor Name"
                            className={`w-full text-xs font-semibold bg-white text-slate-900 border rounded-md px-2.5 py-1.5 focus:outline-none shadow-2xs uppercase ${
                              fieldErrors.vendorName ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-slate-400'
                            }`}
                          />
                          {fieldErrors.vendorName && (
                            <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.vendorName}</p>
                          )}
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            Contact Person :
                          </label>
                          <input
                            type="text"
                            value={contactPerson}
                            onChange={(e) => setContactPerson(e.target.value)}
                            placeholder="Contact Person"
                            className="w-full text-xs bg-white text-slate-900 border border-slate-200 rounded-md px-2.5 py-1.5 focus:border-slate-400 focus:outline-none shadow-2xs"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            (M.) Phone :
                          </label>
                          <input
                            type="text"
                            value={partyMobile}
                            onChange={(e) => setPartyMobile(e.target.value)}
                            placeholder="Phone Number"
                            className="w-full text-xs bg-white text-slate-900 border border-slate-200 rounded-md px-2.5 py-1.5 focus:border-slate-400 focus:outline-none shadow-2xs"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            E-Mail :-
                          </label>
                          <input
                            type="text"
                            value={partyEmail}
                            onChange={(e) => setPartyEmail(e.target.value)}
                            placeholder="Email Address"
                            className="w-full text-xs bg-white text-slate-900 border border-slate-200 rounded-md px-2.5 py-1.5 focus:border-slate-400 focus:outline-none shadow-2xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Address :
                        </label>
                        <input
                          type="text"
                          value={partyAddress}
                          onChange={(e) => setPartyAddress(e.target.value)}
                          placeholder="Address"
                          className="w-full text-xs bg-white text-slate-900 border border-slate-200 rounded-md px-2.5 py-1.5 focus:border-slate-400 focus:outline-none shadow-2xs"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            GST No
                          </label>
                          <input
                            type="text"
                            value={partyGstNo}
                            onChange={(e) => {
                              setPartyGstNo(e.target.value);
                              if (fieldErrors.vendorGstNo) setFieldErrors((p) => ({ ...p, vendorGstNo: undefined }));
                            }}
                            placeholder="GST Number"
                            className={`w-full text-xs font-mono uppercase bg-white text-slate-900 border rounded-md px-2.5 py-1.5 focus:outline-none shadow-2xs ${
                              fieldErrors.vendorGstNo ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-slate-400'
                            }`}
                          />
                          {fieldErrors.vendorGstNo && (
                            <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.vendorGstNo}</p>
                          )}
                        </div>

                        <div>
                          <label htmlFor="po-vendor-state" className="block text-[11px] font-medium text-slate-500 mb-1">
                            State <span className="text-rose-600" title="Required to finalise">*</span>
                          </label>
                          <select
                            id="po-vendor-state"
                            aria-label="Vendor State"
                            value={partyState}
                            onChange={(e) => {
                              setPartyState(e.target.value);
                              if (fieldErrors.vendorState) setFieldErrors((p) => ({ ...p, vendorState: undefined }));
                            }}
                            className={`w-full h-8 text-xs bg-white text-slate-900 border rounded-md px-2 shadow-2xs ${
                              fieldErrors.vendorState ? 'border-rose-400' : 'border-slate-200'
                            }`}
                          >
                            <option value="">Select state</option>
                            {GST_STATE_OPTIONS.map((s) => (
                              <option key={s.code} value={s.name}>{s.name}</option>
                            ))}
                          </select>
                          {fieldErrors.vendorState ? (
                            <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.vendorState}</p>
                          ) : (
                            <p className="mt-1 text-[10px] text-slate-400">
                              {previewVendorStateCode
                                ? `GST state code: ${previewVendorStateCode} (${previewTaxType === 'INTER' ? 'IGST' : 'CGST + SGST'})`
                                : 'Required to finalise — determines CGST/SGST vs IGST'}
                            </p>
                          )}
                        </div>
                      </div>

                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* SECTION 3: Item Builder */}
            <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden shadow-2xs">

              {/* Accordion Bar */}
              <div
                onClick={() => toggleSection('products')}
                className="flex items-center justify-between px-4 py-3 bg-white hover:bg-slate-50/60 cursor-pointer select-none border-b border-slate-100 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 text-slate-400" />
                  <span className="text-xs font-semibold text-slate-900">Items & Pricing ({items.length})</span>
                </div>

                <div className="flex items-center gap-2">
                  {!openSections.products && (
                    <span className="text-[11px] font-bold text-slate-900 font-mono">
                      {formatCurrency(grandTotal)}
                    </span>
                  )}
                  {openSections.products ? (
                    <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </div>
              </div>

              {/* Accordion Content */}
              <AnimatePresence initial={false}>
                {openSections.products && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="overflow-hidden"
                  >
                    <div className="p-4 space-y-3 text-xs">

                      {fieldErrors.items && (
                        <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                          {fieldErrors.items}
                        </div>
                      )}

                      {isLockedAfterReceipt && (
                        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 px-4 text-xs text-amber-900">
                          <span className="font-semibold">Line items are locked.</span>{' '}
                          Goods have been received against this Purchase Order, so its items, project and vendor can no longer be changed. Receipt history and remaining quantities are preserved on the server.
                        </div>
                      )}

                      {/* Items List */}
                      <div className="space-y-2.5">
                        {items.map((item, idx) => (
                          <div
                            key={item.id || idx}
                            className="p-3 border-b border-slate-100 last:border-0 hover:bg-slate-50/40 transition-colors space-y-2 relative"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-bold text-slate-400 font-mono">#{idx + 1}</span>
                                <span className="text-xs font-medium text-slate-700">Item #{idx + 1}</span>
                              </div>

                              <div className="flex items-center gap-2">

                                <button
                                  type="button"
                                  onClick={() => handleRemoveItemRow(idx)}
                                  disabled={items.length <= 1 || isLockedAfterReceipt}
                                  aria-label={`Remove item ${idx + 1}`}
                                  title={isLockedAfterReceipt ? 'Line items are locked after goods receipt' : `Remove item ${idx + 1}`}
                                  className="p-1 text-slate-300 hover:text-rose-600 transition-colors disabled:opacity-20"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <div>
                              <select
                                aria-label={`Pick catalog product for item ${idx + 1}`}
                                value={item.productId || ''}
                                disabled={isLockedAfterReceipt}
                                onChange={(e) => handleSelectPresetProduct(idx, e.target.value)}
                                className="w-full h-7 text-[11px] px-1.5 rounded border border-slate-200 bg-white text-slate-600 focus:border-slate-400 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
                              >
                                <option value="">Pick a product to auto-fill…</option>
                                {products.map((p) => (
                                  <option key={p.id} value={p.id}>{p.code} — {p.name}{p.hsnCode ? ` (HSN ${p.hsnCode})` : ''}</option>
                                ))}
                              </select>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start">
                              <div className="sm:col-span-7">
                                <Textarea
                                  aria-label={`Item ${idx + 1} description`}
                                  rows={2}
                                  value={item.description}
                                  disabled={isLockedAfterReceipt}
                                  onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
                                  className="w-full text-xs p-2 bg-white leading-relaxed border-slate-200 min-h-14"
                                  placeholder="Item description & specifications..."
                                />
                              </div>

                              <div className="sm:col-span-5 grid grid-cols-3 gap-1.5">
                                <div>
                                  <label htmlFor={`po-item-qty-${idx}`} className="block text-[10px] text-slate-500 mb-0.5">Qty <span className="text-rose-600">*</span></label>
                                  <input
                                    id={`po-item-qty-${idx}`}
                                    type="number"
                                    min="1"
                                    value={item.qty}
                                    disabled={isLockedAfterReceipt}
                                    onChange={(e) => handleItemChange(idx, 'qty', Number(e.target.value))}
                                    className="w-full text-xs font-mono p-1.5 border border-slate-200 rounded text-slate-900 bg-white focus:border-slate-400 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
                                  />
                                </div>

                                <div>
                                  <label htmlFor={`po-item-unit-${idx}`} className="block text-[10px] text-slate-500 mb-0.5">Unit</label>
                                  <input
                                    id={`po-item-unit-${idx}`}
                                    type="text"
                                    value={item.unit || 'Pcs'}
                                    disabled={isLockedAfterReceipt}
                                    onChange={(e) => handleItemChange(idx, 'unit', e.target.value)}
                                    placeholder="Unit"
                                    className="w-full text-xs p-1.5 border border-slate-200 rounded text-slate-900 bg-white focus:border-slate-400 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
                                  />
                                </div>

                                <div>
                                  <label htmlFor={`po-item-rate-${idx}`} className="block text-[10px] text-slate-500 mb-0.5">Rate (₹) <span className="text-rose-600">*</span></label>
                                  <input
                                    id={`po-item-rate-${idx}`}
                                    type="number"
                                    min="0"
                                    value={item.rate}
                                    disabled={isLockedAfterReceipt}
                                    onChange={(e) => handleItemChange(idx, 'rate', Number(e.target.value))}
                                    placeholder="Rate"
                                    className="w-full text-xs font-mono p-1.5 border border-slate-200 rounded text-slate-900 bg-white focus:border-slate-400 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] pt-1">
                              <span className="flex items-center gap-1.5">
                                <label htmlFor={`po-item-gst-${idx}`} className="text-slate-500">GST</label>
                                <select
                                  id={`po-item-gst-${idx}`}
                                  value={String(item.taxPercent ?? 18)}
                                  disabled={isLockedAfterReceipt}
                                  onChange={(e) => handleItemChange(idx, 'taxPercent', Number(e.target.value))}
                                  className="h-6 text-[11px] font-mono px-1 rounded border border-slate-200 bg-white text-slate-900 focus:border-slate-400 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
                                >
                                  {GST_RATE_OPTIONS.map((rate) => (
                                    <option key={rate} value={rate}>{rate}%</option>
                                  ))}
                                </select>
                                <span className="text-slate-400 font-mono">
                                  {previewTaxType === 'INTER' ? 'IGST' : 'CGST+SGST'} {formatCurrency(taxPreview.lines[idx]?.taxAmount ?? 0)}
                                </span>
                              </span>
                              <span className="text-slate-400 font-mono">
                                {item.qty} × {formatCurrency(item.rate)}
                              </span>
                              <span className="font-mono font-semibold text-slate-900">
                                {formatCurrency(taxPreview.lines[idx]?.total ?? item.qty * item.rate)}
                              </span>
                            </div>

                          </div>
                        ))}
                      </div>

                      {/* Item Actions & Summary Box */}
                      <div className="flex flex-col sm:flex-row items-start justify-between gap-3 pt-2">
                        <button
                          type="button"
                          onClick={handleAddItemRow}
                          disabled={isLockedAfterReceipt}
                          title={isLockedAfterReceipt ? 'Line items are locked after goods receipt' : undefined}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-200/80 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Row</span>
                        </button>

                        <div className="bg-slate-50/60 rounded-xl p-3 border border-slate-200/80 w-full sm:w-72 space-y-1.5 text-xs">
                          <div className="flex justify-between text-slate-500">
                            <span>Subtotal:</span>
                            <span className="font-mono">{formatCurrency(subtotal)}</span>
                          </div>
                          {previewTaxType === 'INTER' ? (
                            <div className="flex justify-between text-slate-500">
                              <span>IGST:</span>
                              <span className="font-mono">{formatCurrency(igstAmount)}</span>
                            </div>
                          ) : (
                            <>
                              <div className="flex justify-between text-slate-500">
                                <span>CGST:</span>
                                <span className="font-mono">{formatCurrency(cgstAmount)}</span>
                              </div>
                              <div className="flex justify-between text-slate-500">
                                <span>SGST:</span>
                                <span className="font-mono">{formatCurrency(sgstAmount)}</span>
                              </div>
                            </>
                          )}
                          <div className="flex justify-between text-slate-400">
                            <span>Round Off:</span>
                            <span className="font-mono">{formatCurrency(roundOff)}</span>
                          </div>
                          <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200/80 pt-1.5 text-sm">
                            <span>Grand Total:</span>
                            <span className="font-mono">{formatCurrency(grandTotal)}</span>
                          </div>
                        </div>
                      </div>

                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* SECTION 4: Terms & Conditions */}
            <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden shadow-2xs">

              {/* Accordion Bar */}
              <div
                onClick={() => toggleSection('terms')}
                className="flex items-center justify-between px-4 py-3 bg-white hover:bg-slate-50/60 cursor-pointer select-none border-b border-slate-100 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-slate-400" />
                  <span className="text-xs font-semibold text-slate-900">Terms & Conditions</span>
                </div>

                <div className="flex items-center gap-2">
                  {!openSections.terms && (
                    <span className="text-[11px] text-slate-400">{jurisdictionCity} Jurisdiction</span>
                  )}
                  {openSections.terms ? (
                    <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </div>
              </div>

              {/* Accordion Content */}
              <AnimatePresence initial={false}>
                {openSections.terms && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="overflow-hidden"
                  >
                    <div className="p-4 space-y-3 text-xs">
                      <div>
                        <label htmlFor="po-payment-terms" className="block text-[11px] font-medium text-slate-500 mb-1">
                          1. Payment Terms :-
                        </label>
                        <Textarea
                          id="po-payment-terms"
                          rows={4}
                          value={paymentTermsText}
                          onChange={(e) => setPaymentTermsText(e.target.value)}
                          className="w-full text-xs p-2 bg-white font-mono leading-relaxed border-slate-200"
                        />
                      </div>

                      <div>
                        <label htmlFor="po-delivery-terms" className="block text-[11px] font-medium text-slate-500 mb-1">
                          2. Terms & Condition :- (Delivery / Spec Terms)
                        </label>
                        <Textarea
                          id="po-delivery-terms"
                          rows={4}
                          value={deliveryTermsText}
                          onChange={(e) => setDeliveryTermsText(e.target.value)}
                          className="w-full text-xs p-2 bg-white font-mono leading-relaxed border-slate-200"
                        />
                      </div>

                      <div className="pt-2 border-t border-slate-100">
                        <Input
                          label="Jurisdiction City :"
                          value={jurisdictionCity}
                          onChange={(e) => setJurisdictionCity(e.target.value)}
                        />
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

          </div>
        )}

        {/* RIGHT COLUMN: Sticky Live A4 Preview */}
        {(viewMode === 'split' || viewMode === 'preview') && (
          <div className={`${viewMode === 'split' ? 'lg:col-span-6 xl:col-span-6' : 'lg:col-span-12'} sticky top-16 self-start`}>
            <div className="bg-slate-900 rounded-xl overflow-hidden shadow-lg border border-slate-800 flex flex-col max-h-[calc(100vh-5.5rem)]">

              {/* Preview Status Bar */}
              <div className="px-3.5 py-2.5 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800 flex-shrink-0 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span className="text-xs font-medium text-slate-300">Live Document Preview</span>
                  <span className="text-[10px] text-slate-400 font-mono hidden sm:inline">({livePO.poNumber})</span>
                </div>

                {/* Zoom Controls */}
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handleFitToWidth}
                    title="Fit to Width"
                    className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors border border-slate-700"
                  >
                    Fit
                  </button>
                  <button
                    onClick={() => setZoomLevel(100)}
                    title="100% Scale"
                    className="px-1.5 py-0.5 rounded text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors border border-slate-700"
                  >
                    100%
                  </button>
                  <div className="flex items-center bg-slate-800 rounded p-0.5 text-xs text-slate-300 border border-slate-700">
                    <button
                      onClick={() => setZoomLevel(prev => Math.max(40, prev - 10))}
                      title="Zoom Out"
                      className="p-1 hover:bg-slate-700 rounded transition-colors"
                    >
                      <ZoomOut className="w-3 h-3" />
                    </button>
                    <span className="px-1.5 font-mono text-[10px] text-slate-200">
                      {zoomLevel}%
                    </span>
                    <button
                      onClick={() => setZoomLevel(prev => Math.min(150, prev + 10))}
                      title="Zoom In"
                      className="p-1 hover:bg-slate-700 rounded transition-colors"
                    >
                      <ZoomIn className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Document Render Area */}
              <div
                ref={previewContainerRef}
                className="p-4 sm:p-5 bg-slate-900/90 overflow-y-auto overflow-x-auto flex-1"
              >
                <div className="min-w-full w-fit mx-auto flex flex-col items-center">
                  <div
                    style={{
                      width: `${Math.round(794 * (zoomLevel / 100))}px`,
                      height: `${Math.round(documentHeight * (zoomLevel / 100))}px`,
                      position: 'relative',
                    }}
                    className="transition-all duration-150"
                  >
                    <div
                      ref={docContentRef}
                      className="bg-white shadow-2xl border border-slate-300 rounded origin-top-left"
                      style={{
                        width: '794px',
                        minWidth: '794px',
                        transform: `scale(${zoomLevel / 100})`,
                        position: 'absolute',
                        top: 0,
                        left: 0,
                      }}
                    >
                      <PurchaseOrderDocument po={livePO} settings={{ ...companySettings, jurisdictionCity }} id="po-print-root" />
                    </div>
                  </div>
                </div>
              </div>

            </div>
          </div>
        )}

      </div>

      {showReminderSetup && (
        <ReminderSetupDialog
          isOpen={showReminderSetup}
          onClose={() => setShowReminderSetup(false)}
          po={livePO}
        />
      )}

      <ConfirmDialog
        isOpen={discardAction !== null}
        onClose={() => setDiscardAction(null)}
        onConfirm={() => {
          if (discardAction === 'cancel-edit' || editingPoId) {
            onClearEditPO?.();
          }
          handleCreateNewPO();
          setDiscardAction(null);
        }}
        title={discardAction === 'cancel-edit' ? 'Cancel Editing?' : 'Reset Purchase Order?'}
        description="You have unsaved changes in this Purchase Order. Discarding them cannot be undone."
        confirmLabel="Discard Changes"
        variant="destructive"
      />
    </div>
  );
};

export default CreatePOPage;
