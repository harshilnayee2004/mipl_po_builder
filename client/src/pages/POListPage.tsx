import React, { useState, useMemo } from 'react';
import { 
  Search, 
  Plus, 
  Eye, 
  Edit3, 
  Trash2, 
  Bell, 
  FileSpreadsheet
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { PurchaseOrder } from '../types';
import { Card, Button, Input, Select, Badge, DatePicker } from '../components/ui';
import { formatCurrency, formatDate } from '../utils/formatters';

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
  const { purchaseOrders, vendors, updatePOStatus, deletePurchaseOrder, showToast } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedVendor, setSelectedVendor] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('');

  // Filtering logic
  const filteredOrders = useMemo(() => {
    return purchaseOrders.filter(po => {
      // Search
      const matchesSearch = 
        po.poNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        po.vendorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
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

  // Export to CSV
  const handleExportCSV = () => {
    if (filteredOrders.length === 0) {
      showToast('No orders available to export.', 'warning');
      return;
    }

    const headers = ['PO Number', 'Vendor', 'Date', 'Delivery Date', 'Subtotal', 'Tax Amount', 'Grand Total', 'Status'];
    const csvRows = [headers.join(',')];

    filteredOrders.forEach(po => {
      const row = [
        `"${po.poNumber}"`,
        `"${po.vendorName}"`,
        `"${po.poDate}"`,
        `"${po.dateOfSupply}"`,
        po.subtotal,
        po.taxAmount,
        po.grandTotal,
        `"${po.status}"`
      ];
      csvRows.push(row.join(','));
    });

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ProcureFlow_POs_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    showToast('Exported Purchase Orders to CSV!', 'success');
  };

  const statusOptions = [
    { value: 'ALL', label: 'All Statuses' },
    { value: 'Draft', label: 'Draft' },
    { value: 'Pending', label: 'Pending Approval' },
    { value: 'Approved', label: 'Approved' },
    { value: 'Sent', label: 'Sent to Vendor' },
    { value: 'Completed', label: 'Completed' },
    { value: 'Cancelled', label: 'Cancelled' },
  ];

  const vendorOptions = [
    { value: 'ALL', label: 'All Vendors' },
    ...vendors.map(v => ({ value: v.id, label: v.name }))
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/60 pb-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Purchase Orders
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Search, filter, manage status, and print Purchase Order documents.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={handleExportCSV}
            leftIcon={<FileSpreadsheet className="w-4 h-4 text-emerald-600" />}
            className="text-xs font-medium"
          >
            Export CSV
          </Button>
          <Button
            onClick={() => onNavigate('create-po')}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-lg px-4 py-2 shadow-2xs transition-colors"
          >
            PO Builder
          </Button>
        </div>
      </div>

      {/* Filter Toolbar Card */}
      <Card className="p-4 border border-slate-200/80 shadow-2xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Search */}
          <Input
            placeholder="Search PO #, vendor, or item..."
            value={searchQuery}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchQuery(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />

          {/* Status Filter */}
          <Select
            value={selectedStatus}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setSelectedStatus(e.target.value)}
            options={statusOptions}
          />

          {/* Vendor Filter */}
          <Select
            value={selectedVendor}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setSelectedVendor(e.target.value)}
            options={vendorOptions}
          />

          {/* Date Picker Filter */}
          <DatePicker
            value={dateFilter}
            onChange={(val) => setDateFilter(val)}
            placeholder="Filter by date..."
            className="h-8 text-xs bg-white border-slate-200"
          />
        </div>

        {/* Clear Filters reset chip */}
        {(searchQuery || selectedStatus !== 'ALL' || selectedVendor !== 'ALL' || dateFilter) && (
          <div className="mt-3 flex items-center gap-2 pt-3 border-t border-slate-100 text-xs">
            <span className="text-slate-500">Active filters applied.</span>
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedStatus('ALL');
                setSelectedVendor('ALL');
                setDateFilter('');
              }}
              className="text-blue-600 font-semibold hover:underline"
            >
              Reset filters
            </button>
          </div>
        )}
      </Card>

      {/* Purchase Orders Table */}
      <Card className="border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 text-slate-500 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3.5 px-4">PO Number</th>
                <th className="py-3.5 px-4">Vendor Name</th>
                <th className="py-3.5 px-4">Grand Total</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Supply Date</th>
                <th className="py-3.5 px-4">PO Date</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.length > 0 ? (
                filteredOrders.map(po => (
                  <tr key={po.id} className="hover:bg-slate-50/60 transition-colors group">
                    <td className="py-3.5 px-4 font-mono font-semibold text-blue-600">
                      {po.poNumber}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-900">
                      <div>{po.vendorName}</div>
                      <div className="text-[10px] text-slate-400">{po.vendorGstNo}</div>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-900 text-sm">
                      {formatCurrency(po.grandTotal, po.currency)}
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge status={po.status} />
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {formatDate(po.dateOfSupply)}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500">
                      {formatDate(po.poDate)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {/* Preview Document Button */}
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onPreviewPO(po.id)}
                          title="Preview Maharshi Industries PO Printable Document"
                        >
                          <Eye className="w-4 h-4 text-slate-600" />
                        </Button>

                        {/* Edit Button */}
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onEditPO(po.id)}
                          title="Edit PO"
                        >
                          <Edit3 className="w-4 h-4 text-slate-600" />
                        </Button>

                        {/* Add Reminder Button */}
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onAddReminderForPO(po)}
                          title="Add Reminder"
                        >
                          <Bell className="w-4 h-4 text-slate-600" />
                        </Button>

                        {/* Status Change Fast Actions */}
                        {po.status === 'Pending' && (
                          <Button
                            size="sm"
                            onClick={() => updatePOStatus(po.id, 'Approved')}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-7 px-2.5 ml-1"
                          >
                            Approve
                          </Button>
                        )}
                        {po.status === 'Approved' && (
                          <Button
                            size="sm"
                            onClick={() => updatePOStatus(po.id, 'Sent')}
                            className="bg-purple-600 hover:bg-purple-700 text-white text-xs h-7 px-2.5 ml-1"
                          >
                            Send
                          </Button>
                        )}

                        {/* Delete Action */}
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => deletePurchaseOrder(po.id)}
                          title="Delete PO"
                          className="hover:text-rose-600"
                        >
                          <Trash2 className="w-4 h-4 text-slate-400 hover:text-rose-600" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    No Purchase Orders found matching your criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
