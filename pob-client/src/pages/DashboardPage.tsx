import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileText,
  PackageCheck,
  AlertTriangle,
  Plus,
  Eye,
  Edit3,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { Card, Button, Badge, LoadingState, EmptyState, ErrorState } from '../components/ui';
import { formatCurrency, formatDate } from '../utils/formatters';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

interface LowStockItemSummary {
  id: string;
  name: string;
  partNumber?: string | null;
  quantity: number;
  minQty?: number | null;
  unit?: string;
  project?: { id: string; name: string; code: string } | null;
}

interface DashboardPageProps {
  onNavigate: (tab: string, extraId?: string) => void;
  onPreviewPO: (poId: string) => void;
  onEditPO: (poId: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onNavigate,
  onPreviewPO,
  onEditPO,
}) => {
  const { purchaseOrders, isLoading, error, refreshData } = useApp();
  const { user } = useAuth();

  const canAccessIms = Boolean(user?.isAdmin || user?.hasImsAccess);

  const [lowStockItems, setLowStockItems] = useState<LowStockItemSummary[]>([]);
  const [lowStockLoading, setLowStockLoading] = useState(false);
  const [lowStockError, setLowStockError] = useState<string | null>(null);

  const fetchLowStock = useCallback(async () => {
    if (!canAccessIms) return;
    setLowStockLoading(true);
    setLowStockError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/inventory/low-stock`, {
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || json.success === false) {
        throw new Error(json.error || `Failed (${res.status})`);
      }
      setLowStockItems(Array.isArray(json.data) ? json.data : []);
    } catch (err: any) {
      setLowStockError(err?.message || 'Unable to load low-stock alerts');
    } finally {
      setLowStockLoading(false);
    }
  }, [canAccessIms]);

  useEffect(() => {
    void fetchLowStock();
  }, [fetchLowStock]);

  const metrics = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    const posThisMonth = purchaseOrders.filter((po) => {
      if (po.status === 'Cancelled') return false;
      const refDate = po.poDate || po.createdAt;
      if (!refDate) return false;
      const d = new Date(refDate);
      if (isNaN(d.getTime())) return false;
      return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
    });

    const monthTotalValue = posThisMonth.reduce(
      (sum, po) => sum + Number(po.grandTotal || 0),
      0
    );

    const pendingReceipts = purchaseOrders.filter(
      (po) =>
        (po.status === 'Approved' ||
          po.status === 'Sent' ||
          po.status === 'Partially Received') &&
        !po.poNumber.startsWith('TMP/PO/')
    );

    const pendingReceiptsValue = pendingReceipts.reduce(
      (sum, po) => sum + Number(po.grandTotal || 0),
      0
    );

    return {
      monthCount: posThisMonth.length,
      monthTotalValue,
      pendingReceiptsCount: pendingReceipts.length,
      pendingReceiptsValue,
    };
  }, [purchaseOrders]);

  const recentPOs = useMemo(() => {
    return [...purchaseOrders]
      .sort((a, b) => {
        const ta = new Date(a.createdAt || a.poDate).getTime() || 0;
        const tb = new Date(b.createdAt || b.poDate).getTime() || 0;
        return tb - ta;
      })
      .slice(0, 8);
  }, [purchaseOrders]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-lg font-semibold text-slate-900 tracking-tight">
            Dashboard
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Monthly purchase activity, open goods receipts, and inventory alerts.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onNavigate('po-history')}
          >
            <span>All Purchase Orders</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
          <Button
            size="sm"
            onClick={() => onNavigate('create-po', 'NEW')}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            New PO
          </Button>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={refreshData} />}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card
          className="p-5 bg-white border border-slate-200 shadow-2xs hover:border-slate-300 transition-colors cursor-pointer"
          onClick={() => onNavigate('po-history')}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                POs This Month
              </p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {metrics.monthCount}
              </p>
              <p className="text-xs text-slate-500 mt-1 font-mono">
                {formatCurrency(metrics.monthTotalValue)}
              </p>
            </div>
            <div className="p-2 rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
              <FileText className="w-4 h-4" />
            </div>
          </div>
        </Card>

        <Card
          className="p-5 bg-white border border-slate-200 shadow-2xs hover:border-slate-300 transition-colors cursor-pointer"
          onClick={() => onNavigate('po-history')}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Pending Receipts
              </p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {metrics.pendingReceiptsCount}
              </p>
              <p className="text-xs text-slate-500 mt-1 font-mono">
                {formatCurrency(metrics.pendingReceiptsValue)} awaiting GRN
              </p>
            </div>
            <div className="p-2 rounded-lg bg-amber-50 text-amber-700 border border-amber-200">
              <PackageCheck className="w-4 h-4" />
            </div>
          </div>
        </Card>

        <Card className="p-5 bg-white border border-slate-200 shadow-2xs">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Low-Stock Items
              </p>
              {!canAccessIms ? (
                <>
                  <p className="text-2xl font-bold text-slate-400 mt-1 tabular-nums">—</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Requires Inventory access
                  </p>
                </>
              ) : lowStockLoading ? (
                <p className="text-xs text-slate-500 mt-2">Checking stock levels...</p>
              ) : lowStockError ? (
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="text-xs text-rose-700">{lowStockError}</span>
                  <button
                    type="button"
                    onClick={fetchLowStock}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Retry
                  </button>
                </div>
              ) : (
                <>
                  <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                    {lowStockItems.length}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {lowStockItems.length === 0
                      ? 'All tracked items above minimum'
                      : 'At or below minimum threshold'}
                  </p>
                </>
              )}
            </div>
            <div
              className={`p-2 rounded-lg border ${
                canAccessIms && lowStockItems.length > 0
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
        </Card>
      </div>

      {/* Low-stock alert preview strip if IMS accessible & items > 0 */}
      {canAccessIms && !lowStockLoading && !lowStockError && lowStockItems.length > 0 && (
        <Card className="p-4 bg-white border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <h2 className="text-xs font-semibold text-slate-800">
              Low-Stock Inventory Items ({lowStockItems.length})
            </h2>
            <span className="text-[11px] text-slate-500">
              Manage restocking in Inventory app
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {lowStockItems.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-slate-200 bg-slate-50/70 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 truncate">{item.name}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {item.project ? `${item.project.code} · ${item.project.name}` : 'General Stock'}
                  </p>
                </div>
                <Badge variant="warning" className="font-mono shrink-0">
                  {item.quantity}/{item.minQty ?? 0} {item.unit || 'pcs'}
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Recent POs Table */}
      <Card className="bg-white border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Recent Purchase Orders</h2>
            <p className="text-xs text-slate-500">Latest 8 purchase orders across all statuses</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onNavigate('po-history')}
          >
            View All
          </Button>
        </div>

        {isLoading && purchaseOrders.length === 0 ? (
          <LoadingState message="Loading recent purchase orders..." />
        ) : recentPOs.length === 0 ? (
          <EmptyState
            title="No purchase orders yet"
            description="Create your first purchase order to track vendors, GST, and goods receipts."
            actionLabel="Create First PO"
            onAction={() => onNavigate('create-po', 'NEW')}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4">PO Number</th>
                  <th className="py-2.5 px-4">Vendor</th>
                  <th className="py-2.5 px-4">PO Date</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentPOs.map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono font-semibold text-blue-600">
                      {po.poNumber}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {po.vendorName}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                      {formatDate(po.poDate)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {formatCurrency(po.grandTotal, po.currency)}
                    </td>
                    <td className="py-2.5 px-4">
                      <Badge status={po.status} />
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => onPreviewPO(po.id)}
                          title="Preview PO"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => onEditPO(po.id)}
                          title="Edit PO"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

export default DashboardPage;
