import React, { useMemo, useState } from 'react';
import { Database, CheckCircle2, AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import { Modal, Button } from './ui';
import { importApi, type ImportLocalPayload, type ImportLocalResult } from '../services/apiService';
import { useApp } from '../context/AppContext';

interface ImportLocalModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function safeParseArray(key: string): unknown[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function safeParseObject(key: string): Record<string, unknown> | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export const ImportLocalModal: React.FC<ImportLocalModalProps> = ({ isOpen, onClose }) => {
  const { refreshData, showToast } = useApp();
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportLocalResult | null>(null);

  // Read pf_* localStorage keys read-only whenever modal opens
  const preview = useMemo(() => {
    if (!isOpen) {
      return {
        vendors: [],
        products: [],
        purchaseOrders: [],
        reminders: [],
        settings: null,
      };
    }
    return {
      vendors: safeParseArray('pf_vendors'),
      products: safeParseArray('pf_products'),
      purchaseOrders: safeParseArray('pf_purchase_orders'),
      reminders: safeParseArray('pf_reminders'),
      settings: safeParseObject('pf_settings'),
    };
  }, [isOpen]);

  const totalItems =
    preview.vendors.length +
    preview.products.length +
    preview.purchaseOrders.length +
    preview.reminders.length +
    (preview.settings ? 1 : 0);

  const handleRunImport = async () => {
    setError(null);
    setIsImporting(true);
    try {
      const payload: ImportLocalPayload = {
        vendors: preview.vendors,
        products: preview.products,
        purchaseOrders: preview.purchaseOrders,
        reminders: preview.reminders,
        settings: preview.settings,
      };
      const importResult = await importApi.importLocal(payload);
      setResult(importResult);
      await refreshData();
      showToast('Browser data import completed!', 'success');
    } catch (err: any) {
      const message = err?.message || 'Failed to import browser data';
      setError(message);
      showToast(message, 'error');
    } finally {
      setIsImporting(false);
    }
  };

  const handleClose = () => {
    setResult(null);
    setError(null);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Import Old Browser Data (localStorage)"
      maxWidth="md"
    >
      <div className="space-y-4 text-xs text-slate-700">
        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200">
          <ShieldCheck className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
          <div className="space-y-1">
            <p className="font-semibold text-slate-900">Safe & Idempotent Migration</p>
            <p className="text-slate-600 leading-relaxed">
              Reads existing <code className="font-mono bg-slate-200/70 px-1 rounded">pf_*</code> keys from this
              browser and uploads them to PostgreSQL. Existing PO numbers are preserved, duplicate POs are never
              imported twice, and your browser localStorage is left untouched.
            </p>
          </div>
        </div>

        {/* Preview of browser data counts */}
        <div>
          <h4 className="font-semibold text-slate-900 mb-2 flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-slate-500" />
            <span>Preview Found in Browser Storage</span>
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <div className="p-2.5 rounded-lg border border-slate-200 bg-white">
              <div className="text-[11px] text-slate-500">Purchase Orders</div>
              <div className="text-base font-bold text-slate-900 font-mono">{preview.purchaseOrders.length}</div>
            </div>
            <div className="p-2.5 rounded-lg border border-slate-200 bg-white">
              <div className="text-[11px] text-slate-500">Vendors</div>
              <div className="text-base font-bold text-slate-900 font-mono">{preview.vendors.length}</div>
            </div>
            <div className="p-2.5 rounded-lg border border-slate-200 bg-white">
              <div className="text-[11px] text-slate-500">Products</div>
              <div className="text-base font-bold text-slate-900 font-mono">{preview.products.length}</div>
            </div>
            <div className="p-2.5 rounded-lg border border-slate-200 bg-white">
              <div className="text-[11px] text-slate-500">Reminders</div>
              <div className="text-base font-bold text-slate-900 font-mono">{preview.reminders.length}</div>
            </div>
            <div className="p-2.5 rounded-lg border border-slate-200 bg-white">
              <div className="text-[11px] text-slate-500">Company Settings</div>
              <div className="text-base font-bold text-slate-900 font-mono">{preview.settings ? '1' : '0'}</div>
            </div>
          </div>
        </div>

        {totalItems === 0 && !result && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">
            No <code className="font-mono">pf_*</code> records were found in this browser&apos;s localStorage.
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-2">
            <div className="flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Import Result</span>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
              <div>Purchase Orders: <strong>{result.imported.purchaseOrders}</strong> imported, {result.skipped.purchaseOrders} skipped</div>
              <div>Vendors: <strong>{result.imported.vendors}</strong> imported, {result.skipped.vendors} skipped</div>
              <div>Products: <strong>{result.imported.products}</strong> imported, {result.skipped.products} skipped</div>
              <div>Reminders: <strong>{result.imported.reminders}</strong> imported, {result.skipped.reminders} skipped</div>
              <div>Company Settings: <strong>{result.imported.settings}</strong> imported, {result.skipped.settings} skipped</div>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
          <Button variant="outline" size="sm" onClick={handleClose} disabled={isImporting}>
            {result ? 'Done' : 'Close'}
          </Button>
          {!result && (
            <Button
              size="sm"
              onClick={handleRunImport}
              disabled={isImporting || totalItems === 0}
              leftIcon={isImporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
            >
              {isImporting ? 'Importing...' : 'Import to Database'}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default ImportLocalModal;
