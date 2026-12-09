import React, { useEffect, useRef, useState } from 'react';
import { Settings as SettingsIcon, Loader2, ShieldAlert, Upload, AlertCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { settingsApi, resolveSettingsLogoSrc } from '../services/apiService';
import type { CompanySettings } from '../types';
import { GST_STATE_OPTIONS } from '../utils/gst';

export const SettingsPage: React.FC = () => {
  const { companySettings, updateSettings, showToast, refreshData } = useApp();
  const { user } = useAuth();
  const isAdmin = !!user?.isAdmin;

  const [form, setForm] = useState<CompanySettings>(companySettings);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setForm(companySettings);
  }, [companySettings]);

  if (!isAdmin) {
    return (
      <div className="bg-white border border-slate-200/80 rounded-xl p-8 text-center shadow-2xs">
        <ShieldAlert className="w-8 h-8 text-amber-500 mx-auto mb-3" />
        <h2 className="text-sm font-semibold text-slate-900">Access denied</h2>
        <p className="text-xs text-slate-500 mt-1">Company settings are available to administrators only.</p>
      </div>
    );
  }

  const set = (key: keyof CompanySettings, value: string | string[]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleSave = async () => {
    if (savingRef.current) return;
    setFormError(null);
    if (!form.companyName?.trim()) {
      setFormError('Company name is required.');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await updateSettings({
        companyName: form.companyName,
        tagline: form.tagline,
        addressLine1: form.addressLine1,
        addressLine2: form.addressLine2,
        city: form.city,
        state: form.state,
        pincode: form.pincode,
        phone: form.phone,
        fax: form.fax,
        email: form.email,
        website: form.website,
        gstin: form.gstin,
        panNo: form.panNo,
        jurisdictionCity: form.jurisdictionCity,
        defaultPaymentTerms: form.defaultPaymentTerms ?? '',
        defaultDeliveryTerms: form.defaultDeliveryTerms ?? '',
        bankName: form.bankName || '',
        bankAccountNumber: form.bankAccountNumber || '',
        bankIfscCode: form.bankIfscCode || '',
      });
    } catch (err: any) {
      setFormError(err?.message || 'Failed to save settings');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleLogo = async (file: File | undefined) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      showToast('Logo must be a PNG or JPG image.', 'warning');
      return;
    }
    if (file.size > 1024 * 1024) {
      showToast('Logo must be at most 1 MB.', 'warning');
      return;
    }
    setUploading(true);
    try {
      const updated = await settingsApi.uploadLogo(file);
      setForm((prev) => ({ ...prev, ...updated }));
      showToast('Company logo updated.', 'success');
      await refreshData();
    } catch (err: any) {
      showToast(err.message || 'Failed to upload logo', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteLogo = async () => {
    setUploading(true);
    try {
      const updated = await settingsApi.deleteLogo();
      setForm((prev) => ({ ...prev, ...updated }));
      showToast('Company logo removed.', 'info');
      await refreshData();
    } catch (err: any) {
      showToast(err.message || 'Failed to remove logo', 'error');
    } finally {
      setUploading(false);
    }
  };

  const inputCls =
    'w-full text-xs bg-white text-slate-900 border border-slate-200 rounded-md px-2.5 py-1.5 focus:border-slate-400 focus:outline-none shadow-2xs';
  const labelCls = 'block text-[11px] font-medium text-slate-500 mb-1';

  return (
    <div className="space-y-4 max-w-[1000px] mx-auto font-sans text-slate-900 pb-8">
      <header className="flex items-center gap-2.5">
        <SettingsIcon className="w-5 h-5 text-slate-500" />
        <div>
          <h1 className="text-lg font-semibold text-slate-900 tracking-tight">Company Settings</h1>
          <p className="text-xs text-slate-500">Used on PO PDFs. Changes are recorded in the audit log.</p>
        </div>
      </header>

      {formError && (
        <div role="alert" className="bg-rose-50 border border-rose-200 rounded-lg p-3 px-4 text-xs text-rose-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{formError}</span>
        </div>
      )}

      <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-2xs space-y-3 text-xs">
        <h2 className="text-xs font-semibold text-slate-800">Company</h2>
        <div><label className={labelCls}>Company Name <span className="text-rose-600">*</span></label><input value={form.companyName || ''} onChange={(e) => set('companyName', e.target.value)} className={inputCls} /></div>
        <div><label className={labelCls}>Address Line 1</label><input value={form.addressLine1 || ''} onChange={(e) => set('addressLine1', e.target.value)} className={inputCls} /></div>
        <div><label className={labelCls}>Address Line 2</label><input value={form.addressLine2 || ''} onChange={(e) => set('addressLine2', e.target.value)} className={inputCls} /></div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div><label className={labelCls}>City</label><input value={form.city || ''} onChange={(e) => set('city', e.target.value)} className={inputCls} /></div>
          <div>
            <label className={labelCls}>State</label>
            <select value={form.state || ''} onChange={(e) => set('state', e.target.value)} className="w-full h-8 text-xs bg-white border border-slate-200 rounded-md px-2 shadow-2xs">
              {GST_STATE_OPTIONS.map((s) => <option key={s.code} value={s.name}>{s.name}</option>)}
            </select>
          </div>
          <div><label className={labelCls}>Pincode</label><input value={form.pincode || ''} onChange={(e) => set('pincode', e.target.value)} className={inputCls} /></div>
          <div><label className={labelCls}>Jurisdiction City</label><input value={form.jurisdictionCity || ''} onChange={(e) => set('jurisdictionCity', e.target.value)} className={inputCls} /></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className={labelCls}>GSTIN</label><input value={form.gstin || ''} onChange={(e) => set('gstin', e.target.value.toUpperCase())} className={`${inputCls} font-mono uppercase`} /></div>
          <div><label className={labelCls}>PAN</label><input value={form.panNo || ''} onChange={(e) => set('panNo', e.target.value.toUpperCase())} className={`${inputCls} font-mono uppercase`} /></div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div><label className={labelCls}>Phone</label><input value={form.phone || ''} onChange={(e) => set('phone', e.target.value)} className={inputCls} /></div>
          <div><label className={labelCls}>Fax</label><input value={form.fax || ''} onChange={(e) => set('fax', e.target.value)} className={inputCls} /></div>
          <div><label className={labelCls}>Company Email</label><input type="email" value={form.email || ''} onChange={(e) => set('email', e.target.value)} className={inputCls} /></div>
        </div>
      </div>

      <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-2xs space-y-3 text-xs">
        <h2 className="text-xs font-semibold text-slate-800">Logo &amp; PDF</h2>
        <div className="flex items-center gap-4 flex-wrap">
          {resolveSettingsLogoSrc(form) ? (
            <img src={resolveSettingsLogoSrc(form)!} alt="Company logo" className="h-14 w-auto object-contain border border-slate-200 rounded-md bg-white p-1" />
          ) : (
            <div className="h-14 px-4 flex items-center border border-dashed border-slate-300 rounded-md text-slate-400">No logo uploaded</div>
          )}
          <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-slate-200 hover:bg-slate-50 cursor-pointer">
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            {uploading ? 'Uploading…' : 'Upload logo (PNG/JPG, max 1 MB)'}
            <input type="file" accept=".png,.jpg,.jpeg" className="hidden" onChange={(e) => handleLogo(e.target.files?.[0])} />
          </label>
          {form.hasLogo && (
            <button
              type="button"
              disabled={uploading}
              onClick={handleDeleteLogo}
              className="px-3 py-1.5 rounded-md text-xs font-medium border border-rose-200 text-rose-700 hover:bg-rose-50 disabled:opacity-50"
            >
              Remove logo
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label htmlFor="settings-default-payment-terms" className={labelCls}>Default Payment Terms (one per line)</label>
            <textarea
              id="settings-default-payment-terms"
              rows={4}
              value={form.defaultPaymentTerms ?? ''}
              onChange={(e) => set('defaultPaymentTerms', e.target.value)}
              className={inputCls}
              placeholder="e.g. 50% After acceptance of PO."
            />
          </div>
          <div>
            <label htmlFor="settings-default-delivery-terms" className={labelCls}>Default Delivery Terms (one per line)</label>
            <textarea
              id="settings-default-delivery-terms"
              rows={4}
              value={form.defaultDeliveryTerms ?? ''}
              onChange={(e) => set('defaultDeliveryTerms', e.target.value)}
              className={inputCls}
              placeholder="e.g. Delivery within 25 days from the date of PO."
            />
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div><label className={labelCls}>Bank Name</label><input value={form.bankName || ''} onChange={(e) => set('bankName', e.target.value)} className={inputCls} /></div>
          <div><label className={labelCls}>Account Number</label><input value={form.bankAccountNumber || ''} onChange={(e) => set('bankAccountNumber', e.target.value)} className={inputCls} /></div>
          <div><label className={labelCls}>IFSC Code</label><input value={form.bankIfscCode || ''} onChange={(e) => set('bankIfscCode', e.target.value.toUpperCase())} className={`${inputCls} font-mono uppercase`} /></div>
        </div>
        <p className="text-[11px] text-slate-400">Bank details and the logo appear on PO PDFs when set.</p>
      </div>

      <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-2xs space-y-2 text-xs">
        <h2 className="text-xs font-semibold text-slate-800">Email Service</h2>
        <p className="text-slate-600">
          Email delivery is{' '}
          <span className={`font-semibold ${form.emailConfigured ? 'text-emerald-600' : 'text-amber-600'}`}>
            {form.emailConfigured ? 'configured' : 'not configured'}
          </span>{' '}
          on the server. Credentials are managed in the server environment and are never shown here.
        </p>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="px-4 py-1.5 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save Settings'}
        </button>
      </div>
    </div>
  );
};
