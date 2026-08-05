import React from 'react';
import { 
  FileText, 
  Clock, 
  Truck, 
  CreditCard, 
  ArrowUpRight, 
  Plus, 
  ChevronRight, 
  Bell, 
  CheckCircle2, 
  AlertTriangle,
  Eye,
  Send
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Card, CardHeader, CardTitle, CardContent, Button, Badge } from '../components/ui';
import { POTimeline } from '../components/po/POTimeline';
import { formatCurrency, formatDate } from '../utils/formatters';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';

interface DashboardPageProps {
  onNavigate: (tab: string, extraId?: string) => void;
  onPreviewPO: (poId: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate, onPreviewPO }) => {
  const { purchaseOrders, reminders, activityLogs, toggleReminderStatus, updatePOStatus } = useApp();

  // Metrics
  const totalPOs = purchaseOrders.length;
  const totalSpend = purchaseOrders.reduce((sum, po) => sum + po.grandTotal, 0);

  const pendingApprovals = purchaseOrders.filter(po => po.status === 'Pending');
  const pendingApprovalsCount = pendingApprovals.length;
  const pendingApprovalsValue = pendingApprovals.reduce((sum, po) => sum + po.grandTotal, 0);

  const upcomingDeliveries = purchaseOrders.filter(po => po.status === 'Approved' || po.status === 'Sent');
  const upcomingDeliveriesCount = upcomingDeliveries.length;

  const pendingPayments = purchaseOrders.filter(po => po.status !== 'Completed' && po.status !== 'Cancelled');
  const pendingPaymentsValue = pendingPayments.reduce((sum, po) => sum + po.grandTotal, 0);

  // Reminders breakdown
  const todayStr = new Date().toISOString().split('T')[0];
  const overdueReminders = reminders.filter(r => r.status === 'Pending' && r.reminderDate < todayStr);
  const todayReminders = reminders.filter(r => r.reminderDate === todayStr);

  // Analytics chart data
  const monthlyChartData = [
    { month: 'Sep', count: 4, spend: 850000 },
    { month: 'Oct', count: 6, spend: 1200000 },
    { month: 'Nov', count: 8, spend: 1650000 },
    { month: 'Dec', count: 5, spend: 980000 },
    { month: 'Jan', count: 11, spend: 2450000 },
    { month: 'Feb', count: 7, spend: 1820000 },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Top Banner Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/60 pb-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Procurement Overview
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Track Purchase Orders, vendor deliveries, approval workflows, and key reminders.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            onClick={() => onNavigate('create-po')}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-lg px-4 py-2 shadow-2xs transition-colors"
          >
            Create Purchase Order
          </Button>
        </div>
      </div>

      {/* 4 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total POs */}
        <Card className="hover:border-slate-300 transition-all border border-slate-200/80 shadow-2xs">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Total Orders
              </span>
              <div className="p-2 rounded-lg bg-blue-50 text-blue-600">
                <FileText className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-bold text-slate-900 tracking-tight">
                {totalPOs}
              </div>
              <div className="text-xs text-slate-500 mt-1 flex items-center gap-1 font-medium">
                <span className="text-emerald-600 font-semibold inline-flex items-center">
                  +12.5% <ArrowUpRight className="w-3 h-3" />
                </span>
                <span>vs last month</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Pending Approvals */}
        <Card className="hover:border-slate-300 transition-all border border-slate-200/80 shadow-2xs">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Pending Approvals
              </span>
              <div className="p-2 rounded-lg bg-amber-50 text-amber-600">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-bold text-slate-900 tracking-tight">
                {pendingApprovalsCount}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Value: <span className="font-semibold text-slate-700">{formatCurrency(pendingApprovalsValue)}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Card 3: Upcoming Deliveries */}
        <Card className="hover:border-slate-300 transition-all border border-slate-200/80 shadow-2xs">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Upcoming Deliveries
              </span>
              <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                <Truck className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-bold text-slate-900 tracking-tight">
                {upcomingDeliveriesCount}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Next delivery in <span className="font-semibold text-slate-700">19 days</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Card 4: Pending Payments */}
        <Card className="hover:border-slate-300 transition-all border border-slate-200/80 shadow-2xs">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Pending Payments
              </span>
              <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
                <CreditCard className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-bold text-slate-900 tracking-tight truncate">
                {formatCurrency(pendingPaymentsValue)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Across {pendingPayments.length} active orders
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Grid: Chart & Reminders */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Monthly PO Volume Chart */}
        <Card className="lg:col-span-2 border border-slate-200/80 shadow-2xs">
          <CardHeader>
            <div>
              <CardTitle className="text-sm font-bold text-slate-900">Monthly Purchase Order Spend</CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                Total expenditure volume per month in INR (₹)
              </p>
            </div>
          </CardHeader>
          <CardContent className="h-[280px] pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChartData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(val) => `₹${(val / 100000).toFixed(1)}L`}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                />
                <Tooltip
                  formatter={(val: any) => [`₹${Number(val).toLocaleString()}`, 'Spend']}
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: '8px', color: '#fff', fontSize: '12px' }}
                />
                <Bar dataKey="spend" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Right Col: Today's & Overdue Reminders Widget */}
        <Card className="flex flex-col border border-slate-200/80 shadow-2xs">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-blue-600" />
              <CardTitle className="text-sm font-bold text-slate-900">Upcoming Reminders</CardTitle>
            </div>
            <button
              onClick={() => onNavigate('reminders')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
            >
              View all <ChevronRight className="w-3 h-3" />
            </button>
          </CardHeader>

          <CardContent className="space-y-3 flex-1 overflow-y-auto max-h-[290px] p-4">
            {/* Overdue Warning */}
            {overdueReminders.length > 0 && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-rose-700 mb-1">
                  <AlertTriangle className="w-4 h-4" />
                  <span>{overdueReminders.length} Overdue Reminder(s)</span>
                </div>
                {overdueReminders.slice(0, 2).map(rem => (
                  <div key={rem.id} className="mt-1 flex items-center justify-between text-slate-800">
                    <span className="truncate max-w-[180px]">• {rem.title}</span>
                    <button
                      onClick={() => toggleReminderStatus(rem.id)}
                      className="text-[11px] text-rose-600 font-semibold hover:underline"
                    >
                      Mark Done
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Today's Reminders */}
            {todayReminders.length > 0 ? (
              todayReminders.map(rem => (
                <div
                  key={rem.id}
                  className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 flex items-start gap-3"
                >
                  <button
                    onClick={() => toggleReminderStatus(rem.id)}
                    className="mt-0.5 text-slate-400 hover:text-emerald-600 transition-colors"
                  >
                    <CheckCircle2 className={`w-4 h-4 ${rem.status === 'Completed' ? 'text-emerald-500 fill-emerald-50' : ''}`} />
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className={`text-xs font-semibold ${rem.status === 'Completed' ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                      {rem.title}
                    </p>
                    <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                      {rem.description}
                    </p>
                    {rem.poNumber && (
                      <span className="inline-block mt-1 text-[10px] font-mono font-medium text-blue-600">
                        {rem.poNumber}
                      </span>
                    )}
                  </div>
                </div>
              ))
            ) : overdueReminders.length === 0 ? (
              <div className="text-center py-8 text-slate-400 text-xs">
                No pending reminders for today.
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Split Grid: Recent Activity Timeline & Recent PO Table */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Purchase Orders Table (2 cols) */}
        <Card className="lg:col-span-2 border border-slate-200/80 shadow-2xs">
          <CardHeader>
            <div>
              <CardTitle className="text-sm font-bold text-slate-900">Recent Purchase Orders</CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                Latest purchase orders created and pending action
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate('pos')}
              className="text-xs font-medium"
            >
              View All
            </Button>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-500 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">PO Number</th>
                  <th className="py-3 px-4">Vendor</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Delivery Date</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchaseOrders.slice(0, 5).map(po => (
                  <tr key={po.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4 font-mono font-semibold text-blue-600">
                      {po.poNumber}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">
                      {po.vendorName}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">
                      {formatCurrency(po.grandTotal)}
                    </td>
                    <td className="py-3 px-4">
                      <Badge status={po.status} />
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      {formatDate(po.dateOfSupply)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onPreviewPO(po.id)}
                          title="Preview Printable PO"
                        >
                          <Eye className="w-3.5 h-3.5 text-slate-500" />
                        </Button>
                        {po.status === 'Pending' && (
                          <Button
                            size="sm"
                            onClick={() => updatePOStatus(po.id, 'Approved')}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] h-7 px-2.5"
                          >
                            Approve
                          </Button>
                        )}
                        {po.status === 'Approved' && (
                          <Button
                            size="sm"
                            onClick={() => updatePOStatus(po.id, 'Sent')}
                            className="bg-purple-600 hover:bg-purple-700 text-white text-[11px] h-7 px-2.5"
                            leftIcon={<Send className="w-3 h-3" />}
                          >
                            Send
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Activity Timeline Card (1 col) */}
        <Card className="border border-slate-200/80 shadow-2xs">
          <CardHeader>
            <CardTitle className="text-sm font-bold text-slate-900">Activity Timeline</CardTitle>
          </CardHeader>
          <CardContent className="p-4 max-h-[380px] overflow-y-auto">
            <POTimeline logs={activityLogs.slice(0, 6)} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
