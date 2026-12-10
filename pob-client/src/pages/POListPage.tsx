import React, { useState, useMemo } from 'react';
import {
  Search,
  Plus,
  Eye,
  Edit3,
  Trash2,
  Bell,
  FileSpreadsheet,
  ChevronDown,
  ChevronRight,
  TrendingUp,
  FileText,
  CheckCircle2,
  Clock,
  Package,
  Layers,
  Calendar,
  Building2,
  PackageCheck
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { PurchaseOrder } from '../types';
import { Card, Button, Input, Select, Badge, DatePicker, AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogMedia, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction, LoadingState, EmptyState, ErrorState } from '../components/ui';
import { formatCurrency, formatDate } from '../utils/formatters';
import { POTimeline } from '../components/po/POTimeline';
import { ReceiveGoodsModal } from '../components/po/ReceiveGoodsModal';

interface POListPageProps {
  onNavigate: (tab: string, extraId?: string) => void;
  onPreviewPO: (poId: string) => void;
  onEditPO: (poId: string) => void;
  onAddReminderForPO: (po: PurchaseOrder) => void;
}

export const POListPage: React.FC<POListPageProps> = ({
  onNavigate,
  onPreviewPO,
  onEditPO,
  onAddReminderForPO
}) => {
  const { purchaseOrders, vendors, isLoading, error, refreshData, updatePOStatus, deletePurchaseOrder, activityLogs, showToast } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedVendor, setSelectedVendor] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('');

  // Row Expansion State for details drawer
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);

  // Delete confirmation state
  const [deleteConfirmPO, setDeleteConfirmPO] = useState<PurchaseOrder | null>(null);

  // Goods Received (GRN) modal state
  const [receiveTargetPOId, setReceiveTargetPOId] = useState<string | null>(null);
  const receiveTargetPO = useMemo(
    () => purchaseOrders.find((p) => p.id === receiveTargetPOId) || null,
    [purchaseOrders, receiveTargetPOId]
  );

  const canReceiveGoods = (po: PurchaseOrder) => {
    if (po.status === 'Draft' || po.status === 'Cancelled' || po.status === 'Received') {
      return false;
    }
    if (po.poNumber.startsWith('TMP/PO/')) return false;
    return po.items.some((item) => {
      const rem =
        item.remainingQty !== undefined
          ? item.remainingQty
          : Math.max(0, Number(item.qty) - Number(item.receivedQty || 0));
      return rem > 0;
    });
  };

  const toggleRowExpansion = (poId: string) => {
    setExpandedRowId(prev => (prev === poId ? null : poId));
  };

  // KPI Calculations
  const stats = useMemo(() => {
    const totalPOs = purchaseOrders.length;
    const totalValue = purchaseOrders.reduce((sum, po) => sum + po.grandTotal, 0);
    const approvedCount = purchaseOrders.filter(
      (po) =>
        po.status === 'Approved' ||
        po.status === 'Sent' ||
        po.status === 'Partially Received' ||
        po.status === 'Received' ||
        po.status === 'Completed'
    ).length;
    const pendingCount = purchaseOrders.filter(po => po.status === 'Pending').length;

    return { totalPOs, totalValue, approvedCount, pendingCount };
  }, [purchaseOrders]);

  // Filtering logic
  const filteredOrders = useMemo(() => {
    return purchaseOrders.filter(po => {
      // Search
      const matchesSearch =
        po.poNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        po.vendorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (po.createdBy && po.createdBy.toLowerCase().includes(searchQuery.toLowerCase())) ||
        po.items.some(item => item.description.toLowerCase().includes(searchQuery.toLowerCase()));

      // Status
      const matchesStatus = selectedStatus === 'ALL' || po.status === selectedStatus;

      // Vendor
      const matchesVendor = selectedVendor === 'ALL' || po.vendorId === selectedVendor;

      // Date
      const matchesDate = !dateFilter || po.poDate === dateFilter;

      return matchesSearch && matchesStatus && matchesVendor && matchesDate;
    });
  }, [purchaseOrders, searchQuery, selectedStatus, selectedVendor, dateFilter]);

  // Status pill counts
  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: purchaseOrders.length };
    [
      'Draft',
      'Pending',
      'Approved',
      'Sent',
      'Partially Received',
      'Received',
      'Completed',
      'Cancelled',
    ].forEach(st => {
      counts[st] = purchaseOrders.filter(p => p.status === st).length;
    });
    return counts;
  }, [purchaseOrders]);

  // Export to CSV
  const handleExportCSV = () => {
    if (filteredOrders.length === 0) {
      showToast('No orders available to export.', 'warning');
      return;
    }

    const headers = ['PO Number', 'Vendor Name', 'Contact Person', 'Vendor GSTIN', 'PO Date', 'Delivery Date', 'Subtotal', 'Tax Amount', 'Grand Total', 'Status', 'Created By'];
    const csvRows = [headers.join(',')];

    filteredOrders.forEach(po => {
      const row = [
        `"${po.poNumber}"`,
        `"${po.vendorName}"`,
        `"${po.contactPerson || ''}"`,
        `"${po.vendorGstNo || ''}"`,
        `"${po.poDate}"`,
        `"${po.dateOfSupply}"`,
        po.subtotal,
        po.taxAmount,
        po.grandTotal,
        `"${po.status}"`,
        `"${po.createdBy || 'System'}"`
      ];
      csvRows.push(row.join(','));
    });

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MIPL_POs_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    showToast('Exported Purchase Orders to CSV!', 'success');
  };

  const statusPills: { id: string; label: string }[] = [
    { id: 'ALL', label: 'All Orders' },
    { id: 'Approved', label: 'Approved' },
    { id: 'Partially Received', label: 'Partially Received' },
    { id: 'Received', label: 'Received' },
    { id: 'Pending', label: 'Pending' },
    { id: 'Sent', label: 'Sent' },
    { id: 'Completed', label: 'Completed' },
    { id: 'Draft', label: 'Draft' },
    { id: 'Cancelled', label: 'Cancelled' },
  ];

  const vendorOptions = [
    { value: 'ALL', label: 'All Vendors' },
    ...vendors.map(v => ({ value: v.id, label: v.name }))
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Top Title & Primary Actions Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/60 pb-5">
        <div>
          <h1 className="text-lg font-semibold text-slate-900 tracking-tight flex items-center gap-2">
            <FileText className="w-5 h-5 text-blue-600" />
            Purchase Orders History
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Complete records, financial breakdown, lifecycle status, and printable audit logs for all Purchase Orders.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={handleExportCSV}
            leftIcon={<FileSpreadsheet className="w-4 h-4 text-emerald-600" />}
            className="text-xs font-medium border-slate-200 shadow-2xs hover:bg-slate-50"
          >
            Export CSV
          </Button>
          <Button
            onClick={() => onNavigate('create-po')}
            leftIcon={<Plus className="w-4 h-4" />}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-lg px-4 py-2 shadow-sm transition-colors"
          >
            Create New PO
          </Button>
        </div>
      </div>

      {/* KPI Stat Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Orders Card */}
        <Card className="p-4 border border-slate-200/80 shadow-2xs bg-white flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Total Purchase Orders</p>
            <h3 className="text-2xl font-extrabold text-slate-900 mt-1">{stats.totalPOs}</h3>
            <p className="text-[11px] text-slate-600 mt-0.5">Recorded in system</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
            <FileText className="w-6 h-6" />
          </div>
        </Card>

        {/* Total Value Card */}
        <Card className="p-4 border border-slate-200/80 shadow-2xs bg-white flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Total Order Value</p>
            <h3 className="text-2xl font-extrabold text-slate-900 mt-1">{formatCurrency(stats.totalValue)}</h3>
            <p className="text-[11px] text-slate-600 mt-0.5">Cumulative expenditure</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
            <TrendingUp className="w-6 h-6" />
          </div>
        </Card>

        {/* Approved Orders Card */}
        <Card className="p-4 border border-slate-200/80 shadow-2xs bg-white flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Active / Approved</p>
            <h3 className="text-2xl font-extrabold text-emerald-600 mt-1">{stats.approvedCount}</h3>
            <p className="text-[11px] text-slate-600 mt-0.5">Approved, Sent, or Completed</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </Card>

        {/* Pending Approval Card */}
        <Card className="p-4 border border-slate-200/80 shadow-2xs bg-white flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Pending Approval</p>
            <h3 className="text-2xl font-extrabold text-amber-600 mt-1">{stats.pendingCount}</h3>
            <p className="text-[11px] text-slate-600 mt-0.5">Awaiting management sign-off</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
            <Clock className="w-6 h-6" />
          </div>
        </Card>
      </div>

      {/* Filter Toolbar & Quick Status Pills Card */}
      <Card className="p-4 border border-slate-200/80 shadow-2xs bg-white space-y-4">
        {/* Status Filter Tab Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-100">
          {statusPills.map(pill => {
            const count = statusCounts[pill.id] || 0;
            const isActive = selectedStatus === pill.id;
            return (
              <button
                key={pill.id}
                onClick={() => setSelectedStatus(pill.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-2 whitespace-nowrap ${isActive
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
              >
                <span>{pill.label}</span>
                <span className={`px-1.5 py-0.2 text-[10px] rounded-full font-mono ${isActive ? 'bg-slate-700 text-slate-100' : 'bg-slate-200/80 text-slate-600'
                  }`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Detailed Search & Filter Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Multi-field Search */}
          <Input
            aria-label="Search purchase orders"
            placeholder="Search PO #, vendor, or item..."
            value={searchQuery}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchQuery(e.target.value)}
            leftIcon={<Search className="w-4 h-4 text-slate-400" />}
          />

          {/* Vendor Filter */}
          <Select
            aria-label="Filter by vendor"
            value={selectedVendor}
            onChange={(e: any) => setSelectedVendor(e.target.value)}
            options={vendorOptions}
          />

          {/* Date Picker Filter */}
          <DatePicker
            value={dateFilter}
            onChange={(val) => setDateFilter(val)}
            placeholder="Filter by PO date..."
            className="h-9 text-xs bg-white border-slate-200"
          />

          {/* Clear Filters Reset */}
          <div className="flex items-center justify-end">
            {(searchQuery || selectedStatus !== 'ALL' || selectedVendor !== 'ALL' || dateFilter) && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedStatus('ALL');
                  setSelectedVendor('ALL');
                  setDateFilter('');
                }}
                className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline px-2 py-1"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>
      </Card>

      {/* Main Purchase Orders History Table */}
      {error ? (
        <ErrorState
          message={error}
          onRetry={refreshData}
        />
      ) : isLoading && purchaseOrders.length === 0 ? (
        <Card className="border border-slate-200/80 shadow-2xs bg-white">
          <LoadingState message="Loading purchase orders..." />
        </Card>
      ) : (
      <Card className="border border-slate-200/80 shadow-2xs overflow-hidden bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/90 text-slate-500 font-semibold border-b border-slate-200 uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-3 w-8"></th>
                <th className="py-3.5 px-4">PO Details</th>
                <th className="py-3.5 px-4">Vendor Info</th>
                <th className="py-3.5 px-4">Items Breakdown</th>
                <th className="py-3.5 px-4">Key Dates</th>
                <th className="py-3.5 px-4">Financials</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.length > 0 ? (
                filteredOrders.map(po => {
                  const isExpanded = expandedRowId === po.id;
                  const firstItem = po.items[0]?.description || 'No items listed';
                  const remainingItemsCount = po.items.length > 1 ? po.items.length - 1 : 0;

                  return (
                    <React.Fragment key={po.id}>
                      {/* Main Table Row */}
                      <tr
                        className={`hover:bg-slate-50/80 transition-colors group cursor-pointer ${isExpanded ? 'bg-slate-50/90' : ''
                          }`}
                        onClick={() => toggleRowExpansion(po.id)}
                      >
                        {/* Expand Row Indicator */}
                        <td className="py-3.5 px-3 text-slate-400 hover:text-slate-700">
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4 text-blue-600" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </td>

                        {/* PO Details: PO Number & Creator */}
                        <td className="py-3.5 px-4">
                          <div className="font-mono font-bold text-blue-600 text-sm">
                            {po.poNumber}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
                            <span>Created by:</span>
                            <span className="font-medium text-slate-700">{po.createdBy || 'System User'}</span>
                          </div>
                        </td>

                        {/* Vendor Information */}
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                            <span>{po.vendorName}</span>
                          </div>
                          {po.vendorGstNo && (
                            <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                              GST: {po.vendorGstNo}
                            </div>
                          )}
                        </td>

                        {/* Items Breakdown Summary */}
                        <td className="py-3.5 px-4 max-w-[220px]">
                          <div className="text-slate-800 truncate font-medium" title={firstItem}>
                            {firstItem}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
                            <Package className="w-3 h-3 text-slate-400" />
                            <span>{po.items.length} line {po.items.length === 1 ? 'item' : 'items'}</span>
                            {remainingItemsCount > 0 && (
                              <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded">
                                +{remainingItemsCount} more
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Key Dates */}
                        <td className="py-3.5 px-4">
                          <div className="text-slate-700 font-medium flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-slate-400" />
                            <span>PO: {formatDate(po.poDate)}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Supply: {formatDate(po.dateOfSupply)}
                          </div>
                        </td>

                        {/* Financial Calculations */}
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900 text-sm">
                            {formatCurrency(po.grandTotal, po.currency)}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Subtotal: {formatCurrency(po.subtotal, po.currency)} | Tax: {formatCurrency(po.taxAmount, po.currency)}
                          </div>
                        </td>

                        {/* Status Badge */}
                        <td className="py-3.5 px-4">
                          <Badge status={po.status} />
                        </td>

                        {/* Action Buttons */}
                        <td className="py-3.5 px-4 text-right" onClick={e => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1">
                            {/* Preview Printable Document */}
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => onPreviewPO(po.id)}
                              title="Preview 1:1 Maharshi Industries Printable Document"
                            >
                              <Eye className="w-4 h-4 text-slate-600 hover:text-blue-600" />
                            </Button>

                            {/* Edit PO */}
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => onEditPO(po.id)}
                              title="Edit PO Data"
                            >
                              <Edit3 className="w-4 h-4 text-slate-600 hover:text-blue-600" />
                            </Button>

                            {/* Set Reminder */}
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => onAddReminderForPO(po)}
                              title="Add Reminder for PO"
                            >
                              <Bell className="w-4 h-4 text-slate-600 hover:text-amber-600" />
                            </Button>

                            {/* Status Quick Fast Actions */}
                            {po.status === 'Pending' && (
                              <Button
                                size="sm"
                                onClick={() => updatePOStatus(po.id, 'Approved')}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] h-7 px-2.5 ml-1 font-medium"
                              >
                                Approve
                              </Button>
                            )}
                            {po.status === 'Approved' && (
                              <Button
                                size="sm"
                                onClick={() => updatePOStatus(po.id, 'Sent')}
                                className="bg-purple-600 hover:bg-purple-700 text-white text-[11px] h-7 px-2.5 ml-1 font-medium"
                              >
                                Send
                              </Button>
                            )}
                            {canReceiveGoods(po) && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setReceiveTargetPOId(po.id)}
                                leftIcon={<PackageCheck className="w-3.5 h-3.5 text-emerald-600" />}
                                className="border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 text-[11px] h-7 px-2.5 ml-1 font-medium"
                              >
                                Receive goods
                              </Button>
                            )}

                            {/* Delete Button */}
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setDeleteConfirmPO(po)}
                              title="Delete PO"
                              className="hover:text-rose-600"
                            >
                              <Trash2 className="w-4 h-4 text-slate-400 hover:text-rose-600" />
                            </Button>
                          </div>
                        </td>
                      </tr>

                      {/* Expandable Inline Details Drawer */}
                      {isExpanded && (
                        <tr className="bg-slate-50/90 border-b border-slate-200">
                          <td colSpan={8} className="p-4 sm:p-6">
                            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs space-y-6">
                              {/* Header Title inside drawer */}
                              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                                <div>
                                  <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                                    <Layers className="w-4 h-4 text-blue-600" />
                                    Detailed Information for {po.poNumber}
                                  </h4>
                                  <p className="text-xs text-slate-500 mt-0.5">
                                    Vendor: {po.vendorName} | Address: {po.vendorAddress}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2">
                                  {canReceiveGoods(po) && (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => setReceiveTargetPOId(po.id)}
                                      leftIcon={<PackageCheck className="w-3.5 h-3.5 text-emerald-600" />}
                                      className="text-xs font-semibold border-emerald-200 text-emerald-800 bg-emerald-50 hover:bg-emerald-100"
                                    >
                                      Receive goods
                                    </Button>
                                  )}
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => onPreviewPO(po.id)}
                                    leftIcon={<Eye className="w-3.5 h-3.5 text-blue-600" />}
                                    className="text-xs font-semibold border-blue-200 text-blue-700 bg-blue-50/50 hover:bg-blue-100"
                                  >
                                    View Printable Document
                                  </Button>
                                </div>
                              </div>

                              {/* Itemized Line Items Table */}
                              <div>
                                <h5 className="font-bold text-slate-800 text-xs uppercase tracking-wider mb-2">
                                  Line Items Breakdown ({po.items.length})
                                </h5>
                                <div className="border border-slate-200 rounded-lg overflow-hidden">
                                  <table className="w-full text-left text-xs">
                                    <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                                      <tr>
                                        <th className="py-2.5 px-3 w-12 text-center">Sr.</th>
                                        <th className="py-2.5 px-3">Item Description</th>
                                        <th className="py-2.5 px-3 text-center">Qty</th>
                                        <th className="py-2.5 px-3 text-center">Received</th>
                                        <th className="py-2.5 px-3 text-center">Unit</th>
                                        <th className="py-2.5 px-3 text-right">Rate</th>
                                        <th className="py-2.5 px-3 text-right">GST %</th>
                                        <th className="py-2.5 px-3 text-right">Total (₹)</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {po.items.map((item, idx) => (
                                        <tr key={item.id || idx} className="hover:bg-slate-50/50">
                                          <td className="py-2.5 px-3 text-center font-mono text-slate-400">{item.srNo || idx + 1}</td>
                                          <td className="py-2.5 px-3 font-medium text-slate-900">{item.description}{item.hsnCode ? <span className="block text-[10px] font-mono text-slate-400">HSN: {item.hsnCode}</span> : null}</td>
                                          <td className="py-2.5 px-3 text-center font-bold text-slate-800">{item.qty}</td>
                                          <td className="py-2.5 px-3 text-center font-mono text-emerald-700">
                                            {Number(item.receivedQty || 0)}
                                          </td>
                                          <td className="py-2.5 px-3 text-center text-slate-500">{item.unit}</td>
                                          <td className="py-2.5 px-3 text-right text-slate-700">{formatCurrency(item.rate, po.currency)}</td>
                                          <td className="py-2.5 px-3 text-right text-slate-600">{item.taxPercent ?? 18}%</td>
                                          <td className="py-2.5 px-3 text-right font-bold text-slate-900">{formatCurrency(item.total, po.currency)}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                    <tfoot className="bg-slate-50 font-bold border-t border-slate-200 text-slate-900">
                                      <tr>
                                        <td colSpan={7} className="py-2.5 px-3 text-right">Subtotal:</td>
                                        <td className="py-2.5 px-3 text-right">{formatCurrency(po.subtotal, po.currency)}</td>
                                      </tr>
                                      {po.taxType === 'INTER' ? (
                                        <tr>
                                          <td colSpan={7} className="py-2.5 px-3 text-right">IGST:</td>
                                          <td className="py-2.5 px-3 text-right">{formatCurrency(po.igstAmount ?? po.taxAmount, po.currency)}</td>
                                        </tr>
                                      ) : (
                                        <>
                                          <tr>
                                            <td colSpan={7} className="py-2.5 px-3 text-right">CGST:</td>
                                            <td className="py-2.5 px-3 text-right">{formatCurrency(po.cgstAmount ?? Number((po.taxAmount / 2).toFixed(2)), po.currency)}</td>
                                          </tr>
                                          <tr>
                                            <td colSpan={7} className="py-2.5 px-3 text-right">SGST:</td>
                                            <td className="py-2.5 px-3 text-right">{formatCurrency(po.sgstAmount ?? Number((po.taxAmount - (po.cgstAmount ?? Number((po.taxAmount / 2).toFixed(2)))).toFixed(2)), po.currency)}</td>
                                          </tr>
                                        </>
                                      )}
                                      <tr className="text-sm bg-blue-50/60 text-blue-900">
                                        <td colSpan={7} className="py-2.5 px-3 text-right">Grand Total:</td>
                                        <td className="py-2.5 px-3 text-right font-black">{formatCurrency(po.grandTotal, po.currency)}</td>
                                      </tr>
                                    </tfoot>
                                  </table>
                                </div>
                              </div>

                              {/* Two Columns: Payment Milestones & Delivery Details */}
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Payment Milestones */}
                                <div className="space-y-2">
                                  <h5 className="font-bold text-slate-800 text-xs uppercase tracking-wider">
                                    Payment Terms & Milestones
                                  </h5>
                                  {po.paymentTermsMilestones && po.paymentTermsMilestones.length > 0 ? (
                                    <div className="space-y-2">
                                      {po.paymentTermsMilestones.map((m, idx) => (
                                        <div key={m.id || idx} className="p-3 bg-slate-50 rounded-lg border border-slate-100 text-xs flex items-start gap-2.5">
                                          <span className="px-2 py-0.5 bg-blue-100 text-blue-800 font-bold rounded text-[11px] font-mono flex-shrink-0">
                                            {m.percentage}%
                                          </span>
                                          <div>
                                            <p className="text-slate-800 font-medium">{m.condition}</p>
                                            {m.dueDate && (
                                              <p className="text-[10px] text-slate-400 mt-0.5">Target Due Date: {formatDate(m.dueDate)}</p>
                                            )}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="text-xs text-slate-500 italic">Standard payment terms apply.</p>
                                  )}
                                </div>

                                {/* Terms & Conditions */}
                                <div className="space-y-2">
                                  <h5 className="font-bold text-slate-800 text-xs uppercase tracking-wider">
                                    Delivery Terms & Conditions
                                  </h5>
                                  {po.termsAndConditions && po.termsAndConditions.length > 0 ? (
                                    <ul className="space-y-1.5 text-xs text-slate-700">
                                      {po.termsAndConditions.map((term, idx) => (
                                        <li key={idx} className="flex items-start gap-2">
                                          <span className="text-blue-500 font-bold">•</span>
                                          <span>{term}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  ) : (
                                    <p className="text-xs text-slate-500 italic">Standard delivery terms apply.</p>
                                  )}
                                </div>
                              </div>

                              {/* Audit Trail Timeline Log */}
                              <div className="border-t border-slate-100 pt-4">
                                <h5 className="font-bold text-slate-800 text-xs uppercase tracking-wider mb-3">
                                  Activity History Log
                                </h5>
                                <POTimeline logs={activityLogs.filter(l => l.poId === po.id)} />
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8}>
                    {(searchQuery || selectedStatus !== 'ALL' || selectedVendor !== 'ALL' || dateFilter) ? (
                      <EmptyState
                        title="No Purchase Orders match"
                        description="No POs match your active search or filter criteria."
                        actionLabel="Reset Filters"
                        onAction={() => {
                          setSearchQuery('');
                          setSelectedStatus('ALL');
                          setSelectedVendor('ALL');
                          setDateFilter('');
                        }}
                      />
                    ) : (
                      <EmptyState
                        title="No Purchase Orders yet"
                        description="Create your first purchase order to get started."
                        actionLabel="Create Purchase Order"
                        onAction={() => onNavigate('create-po', 'NEW')}
                      />
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
      )}

      {/* Delete Confirmation Alert Dialog */}
      <AlertDialog open={!!deleteConfirmPO} onOpenChange={(open) => { if (!open) setDeleteConfirmPO(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-rose-100 text-rose-600 rounded-full">
              <Trash2 className="size-5" />
            </AlertDialogMedia>
            <AlertDialogTitle>Delete Purchase Order?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to permanently delete PO <span className="font-bold font-mono text-slate-900">{deleteConfirmPO?.poNumber}</span> created for <span className="font-bold text-slate-900">{deleteConfirmPO?.vendorName}</span>? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (deleteConfirmPO) {
                  deletePurchaseOrder(deleteConfirmPO.id);
                  setDeleteConfirmPO(null);
                }
              }}
            >
              Delete Order
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {/* Goods Received Modal */}
      <ReceiveGoodsModal
        po={receiveTargetPO}
        isOpen={!!receiveTargetPO}
        onClose={() => setReceiveTargetPOId(null)}
      />
    </div>
  );
};
