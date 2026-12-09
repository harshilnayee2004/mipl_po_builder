import React, { useCallback, useEffect, useState } from 'react';
import { Package, Plus, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { productApi } from '../services/apiService';
import type { Product } from '../types';
import { GST_RATE_OPTIONS } from '../utils/gst';
import { Modal, ConfirmDialog, LoadingState, EmptyState, ErrorState } from '../components/ui';

const emptyForm = {
  name: '',
  description: '',
  hsnCode: '',
  unit: 'Pcs',
  standardRate: 0,
  taxPercent: 18,
  isActive: true,
};

export const ProductsPage: React.FC = () => {
  const { showToast, refreshData } = useApp();
  const { user } = useAuth();
  const memberships: Array<{ role?: string }> =
    (user as any)?.projectMemberships || (user as any)?.memberships || [];
  const canEdit = !!user?.isAdmin || memberships.some((m) => m.role === 'TL');

  const [rows, setRows] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [includeInactive, setIncludeInactive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await productApi.list({ search: search || undefined, includeInactive }));
    } catch (err: any) {
      setError(err.message || 'Failed to load products');
    } finally {
      setLoading(false);
    }
  }, [search, includeInactive]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      name: p.name || '',
      description: p.description || '',
      hsnCode: p.hsnCode || '',
      unit: p.unit || 'Pcs',
      standardRate: Number(p.standardRate || 0),
      taxPercent: Number(p.taxPercent ?? 18),
      isActive: p.isActive !== false,
    });
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      showToast('Product name is required.', 'warning');
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form, name: form.name.trim(), standardRate: Number(form.standardRate) };
      if (editing) {
        await productApi.update(editing.id, payload);
        showToast(`Product ${payload.name} updated.`, 'success');
      } else {
        await productApi.create(payload as any);
        showToast(`Product ${payload.name} added.`, 'success');
      }
      setFormOpen(false);
      await load();
      await refreshData();
    } catch (err: any) {
      showToast(err.message || 'Failed to save product', 'error');
    } finally {
      setSaving(false);
    }
  };

  const [deactivatingProduct, setDeactivatingProduct] = useState<Product | null>(null);
  const [togglingActive, setTogglingActive] = useState(false);

  const performToggleActive = async (p: Product) => {
    setTogglingActive(true);
    try {
      await productApi.update(p.id, { isActive: p.isActive === false });
      showToast(`Product ${p.name} ${p.isActive === false ? 'activated' : 'deactivated'}.`, 'info');
      setDeactivatingProduct(null);
      await load();
      await refreshData();
    } catch (err: any) {
      showToast(err.message || 'Failed to update product', 'error');
    } finally {
      setTogglingActive(false);
    }
  };

  const handleToggleActive = (p: Product) => {
    if (p.isActive !== false) {
      setDeactivatingProduct(p);
      return;
    }
    void performToggleActive(p);
  };

  const inputCls =
    'w-full text-xs bg-white text-slate-900 border border-slate-200 rounded-md px-2.5 py-1.5 focus:border-slate-400 focus:outline-none shadow-2xs';
  const labelCls = 'block text-[11px] font-medium text-slate-500 mb-1';

  return (
    <div className="space-y-4 max-w-[1400px] mx-auto font-sans text-slate-900">
      <header className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <Package className="w-5 h-5 text-slate-500" />
          <div>
            <h1 className="text-sm font-semibold tracking-tight">Products</h1>
            <p className="text-xs text-slate-500">Product master — picking a product in a PO fills description, HSN, unit, GST rate and rate {canEdit ? '' : '(view only)'}</p>
          </div>
        </div>
        {canEdit && (
          <button type="button" onClick={openCreate} className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700">
            <Plus className="w-3.5 h-3.5" /> Add Product
          </button>
        )}
      </header>

      <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-2xs">
        <div className="flex items-center gap-3 flex-wrap text-xs">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, code, description, HSN…"
              className="w-full text-xs bg-white border border-slate-200 rounded-md pl-8 pr-2.5 py-1.5 shadow-2xs"
            />
          </div>
          <label className="flex items-center gap-1.5 text-slate-600">
            <input type="checkbox" checked={includeInactive} onChange={(e) => setIncludeInactive(e.target.checked)} />
            Show inactive
          </label>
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
                <th className="py-2.5 px-3">Product</th>
                <th className="py-2.5 px-3">HSN/SAC</th>
                <th className="py-2.5 px-3">Unit</th>
                <th className="py-2.5 px-3 text-right">Default Rate</th>
                <th className="py-2.5 px-3 text-right">GST %</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && (
                <tr><td colSpan={7}><LoadingState message="Loading products..." /></td></tr>
              )}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    {search || !includeInactive ? (
                      <EmptyState
                        title="No products match"
                        description="Try clearing your search or showing inactive products."
                        actionLabel="Clear Filters"
                        onAction={() => { setSearch(''); setIncludeInactive(true); }}
                      />
                    ) : (
                      <EmptyState
                        title="No products yet"
                        description="Add products to populate line items quickly on purchase orders."
                        actionLabel={canEdit ? 'Add Product' : undefined}
                        onAction={canEdit ? openCreate : undefined}
                      />
                    )}
                  </td>
                </tr>
              )}
              {rows.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/60">
                  <td className="py-2.5 px-3">
                    <span className="font-medium text-slate-800">{p.name}</span>
                    <span className="block text-[10px] font-mono text-slate-400">{p.code}</span>
                    {p.description ? <span className="block text-[11px] text-slate-400">{p.description}</span> : null}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">{p.hsnCode || '—'}</td>
                  <td className="py-2.5 px-3 text-slate-600">{p.unit}</td>
                  <td className="py-2.5 px-3 text-right font-mono">₹{Number(p.standardRate || 0).toLocaleString('en-IN')}</td>
                  <td className="py-2.5 px-3 text-right font-mono">{p.taxPercent}%</td>
                  <td className="py-2.5 px-3">
                    <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${p.isActive !== false ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                      {p.isActive === false ? 'Inactive' : 'Active'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    {canEdit && (
                      <div className="flex items-center justify-end gap-2">
                        <button type="button" onClick={() => openEdit(p)} className="text-blue-600 hover:text-blue-800 font-medium">Edit</button>
                        <button type="button" onClick={() => handleToggleActive(p)} className="text-slate-500 hover:text-slate-800 font-medium">
                          {p.isActive === false ? 'Activate' : 'Deactivate'}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Product — ${editing.name}` : 'Add Product'}
        maxWidth="lg"
      >
        <div className="space-y-3 text-xs">
          <div><label className={labelCls}>Name *</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} /></div>
          <div><label className={labelCls}>Description</label><textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={labelCls}>HSN/SAC Code</label><input value={form.hsnCode} onChange={(e) => setForm({ ...form, hsnCode: e.target.value.replace(/[^0-9]/g, '') })} placeholder="8471" className={`${inputCls} font-mono`} /></div>
            <div><label className={labelCls}>Unit</label><input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className={inputCls} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={labelCls}>Default Rate (₹)</label><input type="number" min="0" value={form.standardRate} onChange={(e) => setForm({ ...form, standardRate: Number(e.target.value) })} className={inputCls} /></div>
            <div>
              <label className={labelCls}>Default GST Rate</label>
              <select value={String(form.taxPercent)} onChange={(e) => setForm({ ...form, taxPercent: Number(e.target.value) })} className="w-full h-8 text-xs bg-white border border-slate-200 rounded-md px-2 shadow-2xs">
                {GST_RATE_OPTIONS.map((r) => <option key={r} value={r}>{r}%</option>)}
              </select>
            </div>
          </div>
          <label className="flex items-center gap-1.5 text-slate-600">
            <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
            Active (available when picking products on POs)
          </label>
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setFormOpen(false)} className="px-3 py-1.5 rounded-md text-xs font-medium border border-slate-200 hover:bg-slate-50">Cancel</button>
            <button type="button" disabled={saving} onClick={handleSave} className="px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50">
              {saving ? 'Saving…' : editing ? 'Save Changes' : 'Add Product'}
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={!!deactivatingProduct}
        onClose={() => { if (!togglingActive) setDeactivatingProduct(null); }}
        title={`Deactivate ${deactivatingProduct?.name || 'product'}?`}
        description="Inactive products will no longer appear in the PO product picker. Existing POs stay intact."
        confirmLabel="Deactivate Product"
        variant="destructive"
        isLoading={togglingActive}
        onConfirm={() => { if (deactivatingProduct) void performToggleActive(deactivatingProduct); }}
      />
    </div>
  );
};
