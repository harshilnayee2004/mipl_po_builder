import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Building2, Plus, Search, ChevronLeft, ChevronRight, Eye, AlertCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { vendorApi } from '../services/apiService';
import type { Vendor } from '../types';
import { GST_STATE_OPTIONS } from '../utils/gst';
import { formatCurrency } from '../utils/formatters';
import { Modal, ConfirmDialog, LoadingState, EmptyState, ErrorState } from '../components/ui';

const emptyForm = {
  name: '',
  contactPerson: '',
  phone: '',
  email: '',
  address: '',
  state: '',
  gstin: '',
  pan: '',
  paymentTerms: '',
  status: 'Active' as 'Active' | 'Inactive',
};

export const VendorsPage: React.FC = () => {
  const { showToast, refreshData } = useApp();
  const { user } = useAuth();
  const memberships: Array<{ role?: string }> =
    (user as any)?.projectMemberships || (user as any)?.memberships || [];
  const canEdit = !!user?.isAdmin || memberships.some((m) => m.role === 'TL');

  const [rows, setRows] = useState<Vendor[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Vendor | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<'name' | 'email' | 'gstin' | 'pan' | 'state', string>>>({});

  const [detail, setDetail] = useState<Vendor | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Phase 6B step 2: admin-only data issues report (read-only)
  const [issuesOpen, setIssuesOpen] = useState(false);
  const [issues, setIssues] = useState<{
    missingOrInvalid: Array<Vendor & { issues: string[] }>;
    duplicates: Array<{ type: string; key: string; vendors: Array<Pick<Vendor, 'id' | 'name' | 'code' | 'gstin' | 'state'>> }>;
  } | null>(null);
  const [issuesLoading, setIssuesLoading] = useState(false);

  const loadIssues = async () => {
    setIssuesOpen((open) => !open);
    if (issues) return;
    setIssuesLoading(true);
    try {
      setIssues(await vendorApi.dataIssues());
    } catch (err: any) {
      showToast(err.message || 'Failed to load data issues', 'error');
    } finally {
      setIssuesLoading(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await vendorApi.listDetailed({ search: search || undefined, status: statusFilter, page, limit: 10 });
      setRows(result.data);
      setTotal(result.pagination.total);
      setTotalPages(result.pagination.totalPages);
    } catch (err: any) {
      setError(err.message || 'Failed to load vendors');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setFieldErrors({});
    setFormOpen(true);
  };

  const openEdit = (v: Vendor) => {
    setEditing(v);
    setForm({
      name: v.name || '',
      contactPerson: v.contactPerson || '',
      phone: v.phone || '',
      email: v.email || '',
      address: v.address || '',
      state: v.state || '',
      gstin: v.gstin || '',
      pan: v.pan || '',
      paymentTerms: v.paymentTerms || '',
      status: (v.status as 'Active' | 'Inactive') || 'Active',
    });
    setFormError(null);
    setFieldErrors({});
    setFormOpen(true);
  };

  const mapServerVendorError = (msg: string) => {
    const lower = msg.toLowerCase();
    const mapped: Partial<Record<'name' | 'email' | 'gstin' | 'pan' | 'state', string>> = {};
    if (lower.includes('gstin')) mapped.gstin = msg;
    if (lower.includes('pan')) mapped.pan = msg;
    if (lower.includes('state') && !lower.includes('gstin')) mapped.state = msg;
    if (lower.includes('email')) mapped.email = msg;
    if (lower.includes('name')) mapped.name = msg;
    setFieldErrors(mapped);
  };

  const handleSave = async () => {
    if (savingRef.current) return;
    setFormError(null);
    setFieldErrors({});
    if (!form.name.trim()) {
      setFieldErrors({ name: 'Vendor name is required.' });
      setFormError('Please fill in all required fields.');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const payload = { ...form, name: form.name.trim() };
      if (editing) {
        await vendorApi.update(editing.id, payload);
        showToast(`Vendor ${payload.name} updated.`, 'success');
      } else {
        await vendorApi.create(payload as any);
        showToast(`Vendor ${payload.name} added.`, 'success');
      }
      setFormOpen(false);
      await load();
      await refreshData();
    } catch (err: any) {
      const msg = err?.message || 'Failed to save vendor';
      setFormError(msg);
      mapServerVendorError(msg);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const [deactivatingVendor, setDeactivatingVendor] = useState<Vendor | null>(null);
  const [deactivating, setDeactivating] = useState(false);

  const confirmDeactivate = async () => {
    if (!deactivatingVendor) return;
    setDeactivating(true);
    try {
      await vendorApi.deactivate(deactivatingVendor.id);
      showToast(`Vendor ${deactivatingVendor.name} deactivated.`, 'warning');
      setDeactivatingVendor(null);
      await load();
      await refreshData();
    } catch (err: any) {
      showToast(err.message || 'Failed to deactivate vendor', 'error');
    } finally {
      setDeactivating(false);
    }
  };

  const openDetail = async (v: Vendor) => {
    setDetail(v);
    setDetailLoading(true);
    try {
      const full = await vendorApi.get(v.id);
      setDetail(full);
    } catch (err: any) {
      showToast(err.message || 'Failed to load vendor detail', 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const inputCls =
    'w-full text-xs bg-white text-slate-900 border border-slate-200 rounded-md px-2.5 py-1.5 focus:border-slate-400 focus:outline-none shadow-2xs';
  const labelCls = 'block text-[11px] font-medium text-slate-500 mb-1';

  return (
    <div className="space-y-4 max-w-[1400px] mx-auto font-sans text-slate-900">
      <header className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <Building2 className="w-5 h-5 text-slate-500" />
          <div>
            <h1 className="text-lg font-semibold text-slate-900 tracking-tight">Vendors</h1>
            <p className="text-xs text-slate-500">Vendor master — {total} vendor{total === 1 ? '' : 's'} {canEdit ? '' : '(view only)'}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {user?.isAdmin && (
            <button
              type="button"
              onClick={loadIssues}
              className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50"
            >
              Data issues
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700"
            >
              <Plus className="w-3.5 h-3.5" /> Add Vendor
            </button>
          )}
        </div>
      </header>

      {issuesOpen && user?.isAdmin && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 shadow-2xs space-y-3">
          <h2 className="text-xs font-semibold text-amber-900">Data issues (read-only — fix vendors by hand)</h2>
          {issuesLoading && <p className="text-xs text-amber-700">Loading…</p>}
          {!issuesLoading && issues && (
            <>
              <div>
                <p className="text-[11px] font-semibold text-amber-900 mb-1">Missing / invalid state or GSTIN ({issues.missingOrInvalid.length})</p>
                {issues.missingOrInvalid.length === 0 ? (
                  <p className="text-xs text-amber-700">None found.</p>
                ) : (
                  <ul className="space-y-1 text-xs text-amber-800">
                    {issues.missingOrInvalid.map((v) => (
                      <li key={v.id}>
                        <span className="font-medium">{v.name}</span>{' '}
                        <span className="font-mono text-[10px]">{v.code}</span> — {v.issues.join('; ')}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <p className="text-[11px] font-semibold text-amber-900 mb-1">Possible duplicates ({issues.duplicates.length})</p>
                {issues.duplicates.length === 0 ? (
                  <p className="text-xs text-amber-700">None found.</p>
                ) : (
                  <ul className="space-y-1 text-xs text-amber-800">
                    {issues.duplicates.map((d, idx) => (
                      <li key={idx}>
                        Duplicate {d.type}: <span className="font-mono">{d.key}</span> —{' '}
                        {d.vendors.map((v) => `${v.name} (${v.code})`).join(', ')}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      )}

      <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-2xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              aria-label="Search vendors"
              value={search}
              onChange={(e) => { setPage(1); setSearch(e.target.value); }}
              placeholder="Search name, code, GSTIN, email…"
              className="w-full text-xs bg-white border border-slate-200 rounded-md pl-8 pr-2.5 py-1.5 shadow-2xs"
            />
          </div>
          <select
            aria-label="Filter vendors by status"
            value={statusFilter}
            onChange={(e) => { setPage(1); setStatusFilter(e.target.value); }}
            className="h-8 text-xs bg-white border border-slate-200 rounded-md px-2 shadow-2xs"
          >
            <option value="ALL">All vendors</option>
            <option value="Active">Active only</option>
            <option value="Inactive">Inactive only</option>
          </select>
        </div>
      </div>

      {error && (
        <ErrorState message={error} onRetry={load} />
      )}

      <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Vendor</th>
                <th className="py-2.5 px-3">Contact</th>
                <th className="py-2.5 px-3">State</th>
                <th className="py-2.5 px-3">GSTIN</th>
                <th className="py-2.5 px-3 text-right">Orders</th>
                <th className="py-2.5 px-3 text-right">Total Spent</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && (
                <tr><td colSpan={8}><LoadingState message="Loading vendors..." /></td></tr>
              )}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={8}>
                    {search || statusFilter !== 'ALL' ? (
                      <EmptyState
                        title="No vendors match"
                        description="No vendors match your search or status filter."
                        actionLabel="Clear Filters"
                        onAction={() => { setSearch(''); setStatusFilter('ALL'); setPage(1); }}
                      />
                    ) : (
                      <EmptyState
                        title="No vendors yet"
                        description="Add your first vendor to use in purchase orders."
                        actionLabel={canEdit ? 'Add Vendor' : undefined}
                        onAction={canEdit ? openCreate : undefined}
                      />
                    )}
                  </td>
                </tr>
              )}
              {rows.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50/60">
                  <td className="py-2.5 px-3">
                    <span className="font-medium text-slate-800">{v.name}</span>
                    <span className="block text-[10px] font-mono text-slate-400">{v.code}</span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">
                    {v.contactPerson || '—'}
                    <span className="block text-[11px] text-slate-400">{v.phone || v.email || ''}</span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">{v.state || '—'}{v.stateCode ? <span className="text-slate-400"> ({v.stateCode})</span> : null}</td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">{v.gstin || '—'}</td>
                  <td className="py-2.5 px-3 text-right font-mono">{v.totalOrders}</td>
                  <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(Number(v.totalSpent || 0))}</td>
                  <td className="py-2.5 px-3">
                    <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${v.status === 'Active' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                      {v.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center justify-end gap-2">
                      <button type="button" onClick={() => openDetail(v)} className="flex items-center gap-1 text-slate-500 hover:text-slate-900 font-medium">
                        <Eye className="w-3.5 h-3.5" /> View
                      </button>
                      {canEdit && (
                        <>
                          <button type="button" onClick={() => openEdit(v)} className="text-blue-600 hover:text-blue-800 font-medium">Edit</button>
                          {v.status === 'Active' && (
                            <button type="button" onClick={() => setDeactivatingVendor(v)} className="text-rose-600 hover:text-rose-800 font-medium">Deactivate</button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-2.5 text-xs text-slate-500">
          <span>Page {page} of {totalPages} · {total} vendors</span>
          <div className="flex items-center gap-2">
            <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))} className="flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40">
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <button type="button" disabled={page >= totalPages || loading} onClick={() => setPage((p) => p + 1)} className="flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40">
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Create/Edit modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => { if (!saving) setFormOpen(false); }}
        title={editing ? `Edit Vendor — ${editing.name}` : 'Add Vendor'}
        maxWidth="lg"
      >
        <div className="space-y-3 text-xs">
          {formError && (
            <div role="alert" className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}
          <div>
            <label htmlFor="vendor-name" className={labelCls}>Name <span className="text-rose-600">*</span></label>
            <input
              id="vendor-name"
              value={form.name}
              onChange={(e) => {
                setForm({ ...form, name: e.target.value });
                if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
              }}
              className={`${inputCls} ${fieldErrors.name ? 'border-rose-400 focus:border-rose-500' : ''}`}
            />
            {fieldErrors.name && <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.name}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label htmlFor="vendor-contact" className={labelCls}>Contact Person</label><input id="vendor-contact" value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} className={inputCls} /></div>
            <div><label htmlFor="vendor-phone" className={labelCls}>Phone</label><input id="vendor-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputCls} /></div>
          </div>
          <div>
            <label htmlFor="vendor-email" className={labelCls}>Email</label>
            <input
              id="vendor-email"
              type="email"
              value={form.email}
              onChange={(e) => {
                setForm({ ...form, email: e.target.value });
                if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
              }}
              className={`${inputCls} ${fieldErrors.email ? 'border-rose-400 focus:border-rose-500' : ''}`}
            />
            {fieldErrors.email && <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.email}</p>}
          </div>
          <div><label htmlFor="vendor-address" className={labelCls}>Address</label><textarea id="vendor-address" rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className={inputCls} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="vendor-state" className={labelCls}>State</label>
              <select
                id="vendor-state"
                value={form.state}
                onChange={(e) => {
                  setForm({ ...form, state: e.target.value });
                  if (fieldErrors.state) setFieldErrors((p) => ({ ...p, state: undefined }));
                }}
                className={`w-full h-8 text-xs bg-white border rounded-md px-2 shadow-2xs ${fieldErrors.state ? 'border-rose-400' : 'border-slate-200'}`}
              >
                <option value="">Select state</option>
                {GST_STATE_OPTIONS.map((s) => <option key={s.code} value={s.name}>{s.name}</option>)}
              </select>
              {fieldErrors.state && <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.state}</p>}
            </div>
            <div><label htmlFor="vendor-status" className={labelCls}>Status</label>
              <select id="vendor-status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'Active' | 'Inactive' })} className="w-full h-8 text-xs bg-white border border-slate-200 rounded-md px-2 shadow-2xs">
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="vendor-gstin" className={labelCls}>GSTIN</label>
              <input
                id="vendor-gstin"
                value={form.gstin}
                onChange={(e) => {
                  setForm({ ...form, gstin: e.target.value.toUpperCase() });
                  if (fieldErrors.gstin) setFieldErrors((p) => ({ ...p, gstin: undefined }));
                }}
                placeholder="27ABCDE1234F1Z5"
                className={`${inputCls} font-mono uppercase ${fieldErrors.gstin ? 'border-rose-400 focus:border-rose-500' : ''}`}
              />
              {fieldErrors.gstin && <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.gstin}</p>}
            </div>
            <div>
              <label htmlFor="vendor-pan" className={labelCls}>PAN</label>
              <input
                id="vendor-pan"
                value={form.pan}
                onChange={(e) => {
                  setForm({ ...form, pan: e.target.value.toUpperCase() });
                  if (fieldErrors.pan) setFieldErrors((p) => ({ ...p, pan: undefined }));
                }}
                className={`${inputCls} font-mono uppercase ${fieldErrors.pan ? 'border-rose-400 focus:border-rose-500' : ''}`}
              />
              {fieldErrors.pan && <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.pan}</p>}
            </div>
          </div>
          <div><label htmlFor="vendor-terms" className={labelCls}>Payment Terms</label><textarea id="vendor-terms" rows={2} value={form.paymentTerms} onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })} placeholder="e.g. 50% advance, balance against delivery" className={inputCls} /></div>
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" disabled={saving} onClick={() => setFormOpen(false)} className="px-3 py-1.5 rounded-md text-xs font-medium border border-slate-200 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
            <button type="button" disabled={saving} onClick={handleSave} className="px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50">
              {saving ? 'Saving…' : editing ? 'Save Changes' : 'Add Vendor'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Detail modal */}
      <Modal
        isOpen={!!detail}
        onClose={() => setDetail(null)}
        title={detail?.name || 'Vendor Details'}
        maxWidth="lg"
      >
        {detail && (
          <div className="space-y-3 text-xs">
            {detailLoading ? (
              <LoadingState message="Loading vendor details..." />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div><p className="text-slate-400">Code</p><p className="font-mono">{detail.code}</p></div>
                  <div><p className="text-slate-400">Status</p><p>{detail.status}</p></div>
                  <div><p className="text-slate-400">Contact</p><p>{detail.contactPerson || '—'} {detail.phone ? `· ${detail.phone}` : ''}</p></div>
                  <div><p className="text-slate-400">Email</p><p>{detail.email || '—'}</p></div>
                  <div><p className="text-slate-400">State</p><p>{detail.state || '—'} {detail.stateCode ? `(${detail.stateCode})` : ''}</p></div>
                  <div><p className="text-slate-400">GSTIN / PAN</p><p className="font-mono">{detail.gstin || '—'} / {detail.pan || '—'}</p></div>
                  <div><p className="text-slate-400">Total Orders</p><p className="font-mono">{detail.totalOrders}</p></div>
                  <div><p className="text-slate-400">Total Spent</p><p className="font-mono">{formatCurrency(Number(detail.totalSpent || 0))}</p></div>
                </div>
                {detail.address && <div><p className="text-slate-400 mb-0.5">Address</p><p className="whitespace-pre-line">{detail.address}</p></div>}
                {detail.paymentTerms && <div><p className="text-slate-400 mb-0.5">Payment Terms</p><p className="whitespace-pre-line">{detail.paymentTerms}</p></div>}
                <div>
                  <p className="text-slate-400 mb-1.5">PO History</p>
                  {detail.purchaseOrders && detail.purchaseOrders.length > 0 ? (
                    <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                      {detail.purchaseOrders.map((po) => (
                        <div key={po.id} className="flex items-center justify-between px-3 py-2">
                          <span className="font-mono">{po.poNumber}</span>
                          <span className="text-slate-500">{po.status}</span>
                          <span className="font-mono">{formatCurrency(Number(po.grandTotal))}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-slate-400">No purchase orders yet.</p>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={!!deactivatingVendor}
        onClose={() => { if (!deactivating) setDeactivatingVendor(null); }}
        title={`Deactivate ${deactivatingVendor?.name || 'vendor'}?`}
        description="It will no longer appear on new purchase orders. Existing purchase orders stay intact."
        confirmLabel="Deactivate Vendor"
        variant="destructive"
        isLoading={deactivating}
        onConfirm={confirmDeactivate}
      />
    </div>
  );
};
