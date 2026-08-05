import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import { Printer, Download, X, Eye, Sparkles, ArrowLeft, Bell, Loader2 } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { CommandPalette } from './components/layout/CommandPalette';
import { ToastContainer, Modal, Button } from './components/ui';

// Pages
import { DashboardPage } from './pages/DashboardPage';
import { POListPage } from './pages/POListPage';
import { CreatePOPage } from './pages/CreatePOPage';
import { VendorsPage } from './pages/VendorsPage';
import { ProductsPage } from './pages/ProductsPage';
import { RemindersPage } from './pages/RemindersPage';
import { SettingsPage } from './pages/SettingsPage';

// Printable Document
import { PurchaseOrderDocument } from './components/po/PurchaseOrderDocument';
import { POTimeline } from './components/po/POTimeline';
import type { PurchaseOrder } from './types';
import { exportPOToPDF, printPODocument } from './utils/pdfExport';

const MainLayout: React.FC = () => {
  const { purchaseOrders, companySettings, toasts, removeToast, activityLogs, addReminder, showToast } = useApp();

  const [activeTab, setActiveTab] = useState<string>('create-po');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState<boolean>(false);

  // Preview & Modal state
  const [previewPOId, setPreviewPOId] = useState<string | null>(null);
  const [editPOId, setEditPOId] = useState<string | null>(null);
  const [isExportingPDF, setIsExportingPDF] = useState<boolean>(false);

  // Quick Add Reminder Modal for PO
  const [reminderTargetPO, setReminderTargetPO] = useState<PurchaseOrder | null>(null);
  const [remTitle, setRemTitle] = useState('');

  const handleNavigate = (tab: string, extraId?: string) => {
    setActiveTab(tab);
    if (tab === 'create-po') {
      setEditPOId(extraId || null);
    } else if (extraId && tab === 'pos') {
      setPreviewPOId(extraId);
    }
  };

  const handlePreviewPO = (poId: string) => {
    setPreviewPOId(poId);
    // Celebrate approval with confetti
    confetti({
      particleCount: 40,
      spread: 60,
      origin: { y: 0.6 }
    });
  };

  const handlePrintDocument = () => {
    printPODocument();
  };

  const handleExportPDF = async (po: PurchaseOrder) => {
    try {
      setIsExportingPDF(true);
      showToast('Generating Purchase Order PDF...', 'info');
      await exportPOToPDF(po, companySettings);
      showToast('PDF exported and downloaded successfully!', 'success');
    } catch (err) {
      console.error(err);
      showToast('Failed to export PDF. Opening print dialog instead...', 'error');
      printPODocument();
    } finally {
      setIsExportingPDF(false);
    }
  };

  const activePreviewPO = purchaseOrders.find(p => p.id === previewPOId);

  return (
    <div className="flex h-screen bg-slate-50 text-slate-900 overflow-hidden font-sans">
      {/* Toast Notifications */}
      <ToastContainer toasts={toasts} onRemove={removeToast} />

      {/* Global Command Palette (Ctrl+K) */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onNavigate={handleNavigate}
      />

      {/* Collapsible Sidebar */}
      <Sidebar
        activeTab={activeTab}
        onNavigate={handleNavigate}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
      />

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header
          activeTab={activeTab}
          onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
          onNavigate={handleNavigate}
        />

        <main
          className={
            activeTab === 'create-po'
              ? 'flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 pb-4 sm:pb-6 lg:pb-8 pt-0'
              : 'flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8'
          }
        >
          {activeTab === 'dashboard' && (
            <DashboardPage
              onNavigate={handleNavigate}
              onPreviewPO={handlePreviewPO}
            />
          )}

          {activeTab === 'pos' && (
            <POListPage
              onNavigate={handleNavigate}
              onPreviewPO={handlePreviewPO}
              onEditPO={(id) => handleNavigate('create-po', id)}
              onAddReminderForPO={(po) => setReminderTargetPO(po)}
            />
          )}

          {activeTab === 'create-po' && (
            <CreatePOPage
              onNavigate={handleNavigate}
              onPreviewPO={handlePreviewPO}
              editPOId={editPOId}
            />
          )}

          {activeTab === 'vendors' && <VendorsPage />}

          {activeTab === 'products' && <ProductsPage />}

          {activeTab === 'reminders' && <RemindersPage />}

          {activeTab === 'settings' && <SettingsPage />}
        </main>
      </div>

      {/* PURCHASE ORDER PREVIEW MODAL (Document Replica) */}
      <Modal
        isOpen={!!previewPOId}
        onClose={() => setPreviewPOId(null)}
        maxWidth="full"
        title={
          <div className="flex items-center gap-3">
            <span className="font-mono font-bold text-blue-600">
              {activePreviewPO?.poNumber}
            </span>
            <span className="text-xs text-slate-500 font-normal">
              1:1 Printable Document Template Replica
            </span>
          </div>
        }
      >
        {activePreviewPO && (
          <div className="space-y-6">
            {/* Top Toolbar Actions */}
            <div className="flex items-center justify-between bg-slate-100 p-3 rounded-xl border border-slate-200 no-print">
              <div className="text-xs text-slate-600 flex items-center gap-2 font-medium">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>Visual preview matched to Maharshi Industries PO layout</span>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  leftIcon={<Bell className="w-3.5 h-3.5 text-blue-600" />}
                  onClick={() => {
                    setReminderTargetPO(activePreviewPO);
                  }}
                >
                  Set Reminder
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setPreviewPOId(null);
                    handleNavigate('create-po', activePreviewPO.id);
                  }}
                >
                  Edit PO
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  disabled={isExportingPDF}
                  onClick={() => handleExportPDF(activePreviewPO)}
                  leftIcon={isExportingPDF ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5 text-blue-600" />}
                  className="text-xs font-medium border-blue-300 text-blue-700 bg-blue-50 hover:bg-blue-100"
                >
                  {isExportingPDF ? 'Preparing...' : 'Save as PDF'}
                </Button>

                <Button
                  size="sm"
                  onClick={handlePrintDocument}
                  leftIcon={<Printer className="w-4 h-4" />}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-2xs"
                >
                  Print PO
                </Button>
              </div>
            </div>

            {/* Document Rendering */}
            <div className="bg-slate-200 p-4 sm:p-8 rounded-xl overflow-x-auto flex justify-center">
              <div className="bg-white shadow-2xl border border-slate-300 rounded max-w-[820px] w-full">
                <PurchaseOrderDocument po={activePreviewPO} settings={companySettings} id="po-modal-print-root" />
              </div>
            </div>

            {/* Activity History below preview */}
            <div className="border-t border-slate-200 pt-6 no-print">
              <h3 className="text-sm font-bold text-slate-900 mb-4">
                Activity Audit Log for {activePreviewPO.poNumber}
              </h3>
              <POTimeline logs={activityLogs.filter(l => l.poId === activePreviewPO.id)} />
            </div>
          </div>
        )}
      </Modal>

      {/* QUICK ADD REMINDER MODAL FOR PO */}
      <Modal
        isOpen={!!reminderTargetPO}
        onClose={() => setReminderTargetPO(null)}
        title={`Add Reminder for ${reminderTargetPO?.poNumber}`}
        maxWidth="md"
      >
        {reminderTargetPO && (
          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold mb-1">Reminder Title</label>
              <input
                type="text"
                value={remTitle}
                onChange={e => setRemTitle(e.target.value)}
                placeholder="e.g. Verify dispatch testing video..."
                className="w-full h-9 px-3 border border-slate-200 rounded-lg bg-white text-slate-900 text-sm focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setReminderTargetPO(null)}>Cancel</Button>
              <Button
                onClick={() => {
                  if (remTitle) {
                    addReminder({
                      poId: reminderTargetPO.id,
                      poNumber: reminderTargetPO.poNumber,
                      title: remTitle,
                      description: `Follow up with ${reminderTargetPO.vendorName} on supply date.`,
                      reminderDate: reminderTargetPO.dateOfSupply,
                      reminderTime: '10:00',
                      priority: 'High',
                      notificationType: 'In-App',
                      repeat: 'None'
                    });
                    setReminderTargetPO(null);
                    setRemTitle('');
                  }
                }}
              >
                Add Reminder
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export function App() {
  return (
    <AppProvider>
      <MainLayout />
    </AppProvider>
  );
}

export default App;
