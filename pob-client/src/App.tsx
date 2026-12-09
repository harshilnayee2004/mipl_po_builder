import React, { lazy, Suspense, useState } from 'react';
import { Printer, Download, Bell, Loader2, ChevronRight, AlertCircle, RefreshCw } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { CommandPalette } from './components/layout/CommandPalette';
import { Toaster, Modal, Button, TooltipProvider, ConfirmDialog, LoadingState } from './components/ui';

// Pages
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })));
const CreatePOPage = lazy(() => import('./pages/CreatePOPage').then((module) => ({ default: module.CreatePOPage })));
const POListPage = lazy(() => import('./pages/POListPage').then((module) => ({ default: module.POListPage })));
const RemindersPage = lazy(() => import('./pages/RemindersPage').then((module) => ({ default: module.RemindersPage })));
const AuditLogPage = lazy(() => import('./pages/AuditLogPage').then((module) => ({ default: module.AuditLogPage })));
const VendorsPage = lazy(() => import('./pages/VendorsPage').then((module) => ({ default: module.VendorsPage })));
const ProductsPage = lazy(() => import('./pages/ProductsPage').then((module) => ({ default: module.ProductsPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((module) => ({ default: module.SettingsPage })));

// Printable Document
import { PurchaseOrderDocument } from './components/po/PurchaseOrderDocument';
import { POTimeline } from './components/po/POTimeline';
import { ReminderSetupDialog } from './components/ReminderSetupDialog';
import type { PurchaseOrder } from './types';
import { exportPOToPDF, printPODocument } from './utils/pdfExport';

import { AuthLoadingScreen } from './components/auth/AuthLoadingScreen';
import { LogoutModal } from './components/auth/LogoutModal';

const MainLayout: React.FC = () => {
  const {
    purchaseOrders,
    companySettings,
    activityLogs,
    addReminder,
    showToast,
    isLoading: isAppLoading,
    error: appError,
    refreshData,
  } = useApp();
  const { logout } = useAuth();

  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState<boolean>(false);

  // Logout Modal State
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState<boolean>(false);
  const [isLoggingOut, setIsLoggingOut] = useState<boolean>(false);

  // Preview & Modal state
  const [previewPOId, setPreviewPOId] = useState<string | null>(null);
  const [isExportingPDF, setIsExportingPDF] = useState<boolean>(false);
  const [showReminderSetup, setShowReminderSetup] = useState<boolean>(false);
  const [exportedPO, setExportedPO] = useState<PurchaseOrder | null>(null);

  // New PO state
  const [resetPOTrigger, setResetPOTrigger] = useState<number>(0);

  // Quick Add Reminder Modal for PO
  const [reminderTargetPO, setReminderTargetPO] = useState<PurchaseOrder | null>(null);
  const [remTitle, setRemTitle] = useState('');

  // Editing PO state (in-memory; pf_* localStorage keys are not overwritten)
  const [editingPoId, setEditingPoId] = useState<string | null>(null);
  const [hasUnsavedPOChanges, setHasUnsavedPOChanges] = useState<boolean>(false);
  const [pendingNavConfirm, setPendingNavConfirm] = useState<{
    title: string;
    description: string;
    onConfirm: () => void;
  } | null>(null);

  const applyNavigate = (tab: string, extraId?: string) => {
    if (extraId) {
      setEditingPoId(extraId);
      setActiveTab(tab);
    } else {
      setActiveTab(tab);
    }
  };

  const applyNewPO = () => {
    setEditingPoId(null);
    setActiveTab('create-po');
    setResetPOTrigger(prev => prev + 1);
  };

  const handleNavigate = (tab: string, extraId?: string) => {
    if (extraId === 'NEW') {
      handleNewPO();
      return;
    }
    if (activeTab === 'create-po' && tab !== 'create-po' && hasUnsavedPOChanges) {
      setPendingNavConfirm({
        title: 'Leave without saving?',
        description: 'You have unsaved changes in the Purchase Order form. Leaving this page will discard them.',
        onConfirm: () => applyNavigate(tab, extraId),
      });
      return;
    }
    if (extraId && hasUnsavedPOChanges && editingPoId !== extraId) {
      setPendingNavConfirm({
        title: 'Switch Purchase Order?',
        description: 'You have unsaved changes in the current Purchase Order. Switching will discard them.',
        onConfirm: () => applyNavigate(tab, extraId),
      });
      return;
    }
    applyNavigate(tab, extraId);
  };

  const handleNewPO = () => {
    if (hasUnsavedPOChanges) {
      setPendingNavConfirm({
        title: 'Discard unsaved changes?',
        description: 'You have unsaved changes in the Purchase Order form. Starting a new PO will discard them.',
        onConfirm: applyNewPO,
      });
      return;
    }
    applyNewPO();
  };

  const handleConfirmLogout = async () => {
    try {
      setIsLoggingOut(true);
      await logout();
      showToast('Successfully signed out.', 'info');
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoggingOut(false);
      setIsLogoutModalOpen(false);
    }
  };

  const handlePreviewPO = (poId: string) => {
    setPreviewPOId(poId);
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
      setExportedPO(po);
      setShowReminderSetup(true);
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
      <Toaster />

      {/* Global Command Palette (Ctrl+K) */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onOpen={() => setIsCommandPaletteOpen(true)}
        onNavigate={handleNavigate}
      />

      {/* Collapsible Sidebar */}
      <Sidebar
        activeTab={activeTab}
        onNavigate={(tab) => {
          handleNavigate(tab);
          setMobileNavOpen(false);
        }}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onNewPO={() => {
          handleNewPO();
          setMobileNavOpen(false);
        }}
      />

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header
          activeTab={activeTab}
          editingPoNumber={editingPoId ? purchaseOrders.find((p) => p.id === editingPoId)?.poNumber : undefined}
          onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
          onNavigate={handleNavigate}
          onOpenMobileMenu={() => setMobileNavOpen(true)}
          onRequestLogout={() => setIsLogoutModalOpen(true)}
        />

        <main
          className={
            activeTab === 'create-po'
              ? 'flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 pb-4 sm:pb-6 lg:pb-8 pt-0'
              : 'flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8'
          }
        >
          {appError && (
            <div className="my-3 p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-3 text-xs text-rose-800 no-print">
              <div className="flex items-center gap-2 font-medium">
                <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                <span>{appError}</span>
              </div>
              <button
                onClick={refreshData}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-rose-200 hover:bg-rose-100 text-rose-700 font-semibold transition-colors"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {isAppLoading && (
            <div className="my-2 px-3 py-1.5 bg-blue-50 border border-blue-100 rounded-lg inline-flex items-center gap-2 text-xs text-blue-700 font-medium no-print">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Syncing data from server...</span>
            </div>
          )}

          <Suspense fallback={<LoadingState message="Loading page..." />}>
          {activeTab === 'dashboard' && (
            <DashboardPage
              onNavigate={handleNavigate}
              onPreviewPO={handlePreviewPO}
              onEditPO={(poId) => handleNavigate('create-po', poId)}
            />
          )}

          {/* Always mounted – hidden when on another tab to avoid remount resetting state */}
          <div className={activeTab === 'create-po' ? 'contents' : 'hidden'}>
            <CreatePOPage
              onNavigate={handleNavigate}
              resetPOTrigger={resetPOTrigger}
              editingPoId={editingPoId}
              onClearEditPO={() => setEditingPoId(null)}
              onSavedPO={(saved) => setEditingPoId(saved.id)}
              onDirtyChange={setHasUnsavedPOChanges}
            />
          </div>

          {(activeTab === 'po-history' || activeTab === 'po-list') && (
            <POListPage
              onNavigate={handleNavigate}
              onPreviewPO={handlePreviewPO}
              onEditPO={(poId) => handleNavigate('create-po', poId)}
              onAddReminderForPO={(po) => setReminderTargetPO(po)}
            />
          )}

          {activeTab === 'reminders' && <RemindersPage />}

          {activeTab === 'audit-log' && <AuditLogPage />}

          {activeTab === 'vendors' && <VendorsPage />}

          {activeTab === 'products' && <ProductsPage />}

          {activeTab === 'settings' && <SettingsPage />}
          </Suspense>
        </main>
      </div>

      {/* Floating PO-in-progress indicator */}
      {activeTab !== 'create-po' && (hasUnsavedPOChanges || editingPoId) && (
        <div className="fixed bottom-6 right-6 z-40">
          <button
            onClick={() => setActiveTab('create-po')}
            className="flex items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-full shadow-sm hover:border-slate-300 transition-colors group cursor-pointer"
            title="Return to PO Builder"
          >
            <span className="h-2 w-2 rounded-full bg-blue-600 flex-shrink-0" />

            {/* Label + PO number */}
            <span className="text-xs font-medium text-slate-600 group-hover:text-slate-900 transition-colors">
              PO in progress
              {purchaseOrders.find(p => p.id === editingPoId)?.poNumber && (
                <>
                  <span className="mx-1.5 text-slate-300">·</span>
                  <span className="font-mono font-semibold text-slate-800">
                    {purchaseOrders.find(p => p.id === editingPoId)!.poNumber}
                  </span>
                </>
              )}
            </span>

            <ChevronRight className="w-3 h-3 text-slate-400 group-hover:text-slate-600 flex-shrink-0" />
          </button>
        </div>
      )}

      {/* Sign Out Confirmation Modal */}
      <LogoutModal
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
        onConfirm={handleConfirmLogout}
        isLoading={isLoggingOut}
      />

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
                    handleNavigate('create-po');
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
            <div className="bg-slate-200 p-4 sm:p-8 rounded-xl overflow-x-auto">
              <div className="min-w-full w-fit mx-auto">
                <div className="bg-white shadow-2xl border border-slate-300 rounded max-w-[820px] w-full">
                  <PurchaseOrderDocument po={activePreviewPO} settings={companySettings} id="po-modal-print-root" />
                </div>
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

      {/* Reminder Setup Dialog after PDF Export */}
      {exportedPO && (
        <ReminderSetupDialog
          isOpen={showReminderSetup}
          onClose={() => setShowReminderSetup(false)}
          po={exportedPO}
        />
      )}

      <ConfirmDialog
        isOpen={!!pendingNavConfirm}
        onClose={() => setPendingNavConfirm(null)}
        title={pendingNavConfirm?.title || 'Discard changes?'}
        description={pendingNavConfirm?.description || ''}
        confirmLabel="Discard Changes"
        variant="destructive"
        onConfirm={() => {
          pendingNavConfirm?.onConfirm();
          setPendingNavConfirm(null);
        }}
      />
    </div>
  );
};

// Auth
import { AuthProvider, useAuth } from './context/AuthContext';
import { LoginPage } from './pages/LoginPage';
import { AccessDeniedView } from './components/auth/AccessDeniedView';
import { ForcePasswordChangeModal } from './components/auth/ForcePasswordChangeModal';

const AuthGuard: React.FC = () => {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <AuthLoadingScreen />;
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  if (user?.mustChangePassword) {
    return <ForcePasswordChangeModal />;
  }

  if (user && !user.hasPoAccess && !user.isAdmin) {
    return <AccessDeniedView />;
  }

  return <MainLayout />;
};

export function App() {
  return (
    <TooltipProvider>
      <AuthProvider>
        <AppProvider>
          <AuthGuard />
        </AppProvider>
      </AuthProvider>
    </TooltipProvider>
  );
}

export default App;

