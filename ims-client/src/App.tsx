import React, { lazy, Suspense, useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { InventoryProvider, useInventory } from './context/InventoryContext';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { BootstrapSetupModal } from './components/auth/BootstrapSetupModal';
import { AccessDeniedView } from './components/auth/AccessDeniedView';
import { AuthLoadingScreen } from './components/auth/AuthLoadingScreen';
import { ForcePasswordChangeModal } from './components/auth/ForcePasswordChangeModal';
import { LoginPage } from './pages/LoginPage';
import { LogoutModal } from './components/auth/LogoutModal';
import { LoadingState } from './components/ui';

// Pages
const ProjectsPage = lazy(() => import('./pages/ProjectsPage').then((module) => ({ default: module.ProjectsPage })));
const ItemsPage = lazy(() => import('./pages/ItemsPage').then((module) => ({ default: module.ItemsPage })));
const POSyncPage = lazy(() => import('./pages/POSyncPage').then((module) => ({ default: module.POSyncPage })));
const UsersPage = lazy(() => import('./pages/UsersPage').then((module) => ({ default: module.UsersPage })));

// Modals
import { CreateProjectModal } from './components/modals/CreateProjectModal';
import { ManageMembersModal } from './components/modals/ManageMembersModal';
import { InventoryItemModal } from './components/modals/InventoryItemModal';
import { POSyncModal } from './components/modals/POSyncModal';
import { CommandPalette } from './components/layout/CommandPalette';
import type { Project, InventoryItem } from './types/inventory';

const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useInventory();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none max-w-sm w-full" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto px-3.5 py-3 rounded-lg shadow-sm border flex items-start justify-between gap-2.5 text-xs font-medium ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : toast.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : toast.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-white border-border text-slate-800'
          }`}
        >
          <span className="flex-1 leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => removeToast(toast.id)}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-slate-700 shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      ))}
    </div>
  );
};

// Guard component for User Management route
const ProtectedUsersRoute: React.FC = () => {
  const { user } = useAuth();
  const userMemberships = user?.memberships || user?.projectMemberships || [];
  const isCanManageUsers = !!user?.isAdmin || userMemberships.some((m) => m.role === 'TL');

  if (!isCanManageUsers) {
    return <AccessDeniedView />;
  }

  return <UsersPage />;
};


// Synchronizes the router state (path parameters) with the legacy Context state
const RouterContextSync: React.FC = () => {
  const location = useLocation();
  const params = useParams();
  const { setActiveTab, setSelectedProjectId, refreshItems } = useInventory();

  useEffect(() => {
    const path = location.pathname;
    
    if (path.startsWith('/projects') && !path.includes('/items')) {
      setActiveTab('projects');
    } else if (path === '/inventory') {
      setActiveTab('items');
      setSelectedProjectId('ALL');
    } else if (path.startsWith('/projects/') && path.endsWith('/items')) {
      setActiveTab('items');
      if (params.projectId) {
        setSelectedProjectId(params.projectId);
      }
    } else if (path === '/po-sync') {
      setActiveTab('po-sync');
    } else if (path === '/users') {
      setActiveTab('users');
    }
  }, [location.pathname, params.projectId, setActiveTab, setSelectedProjectId]);

  // Re-fetch items if the query path changes
  useEffect(() => {
    const path = location.pathname;
    if (path === '/inventory') {
      refreshItems();
    } else if (path.startsWith('/projects/') && path.endsWith('/items') && params.projectId) {
      refreshItems({ projectId: params.projectId });
    }
  }, [location.pathname, params.projectId, refreshItems]);

  return null;
};

const MainLayout: React.FC = () => {
  const { logout } = useAuth();

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);

  // Modal States
  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [manageMembersProject, setManageMembersProject] = useState<Project | null>(null);

  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [defaultItemProjectId, setDefaultItemProjectId] = useState<string | null>(null);

  const [isPOSyncOpen, setIsPOSyncOpen] = useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  const handleConfirmLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
    } finally {
      setIsLoggingOut(false);
      setIsLogoutModalOpen(false);
    }
  };

  const handleOpenCreateProject = () => {
    setEditingProject(null);
    setIsCreateProjectOpen(true);
  };

  const handleOpenEditProject = (project: Project) => {
    setEditingProject(project);
    setIsCreateProjectOpen(true);
  };

  const handleOpenAddItem = (projectId?: string | null) => {
    setEditingItem(null);
    setDefaultItemProjectId(projectId || null);
    setIsItemModalOpen(true);
  };

  const handleOpenEditItem = (item: InventoryItem) => {
    setEditingItem(item);
    setIsItemModalOpen(true);
  };

  return (
    <div className="flex h-screen bg-slate-50 text-slate-900 overflow-hidden font-sans">
      <ToastContainer />

      {/* Collapsible POB-style White Sidebar */}
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onOpenSearch={() => setIsCommandPaletteOpen(true)}
      />

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header
          onOpenMobileMenu={() => setMobileNavOpen(true)}
          onRequestLogout={() => setIsLogoutModalOpen(true)}
        />


        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <Suspense fallback={<LoadingState message="Loading page..." />}>
          <Routes>
            <Route path="/" element={<Navigate to="/projects" replace />} />
            
            <Route
              path="/projects"
              element={
                <>
                  <RouterContextSync />
                  <ProjectsPage
                    onOpenCreateProject={handleOpenCreateProject}
                    onOpenEditProject={handleOpenEditProject}
                    onOpenManageMembers={(project) => setManageMembersProject(project)}
                  />
                </>
              }
            />

            <Route
              path="/inventory"
              element={
                <>
                  <RouterContextSync />
                  <ItemsPage
                    onOpenAddItem={handleOpenAddItem}
                    onOpenEditItem={handleOpenEditItem}
                    onOpenPOSync={() => setIsPOSyncOpen(true)}
                  />
                </>
              }
            />

            <Route
              path="/projects/:projectId/items"
              element={
                <>
                  <RouterContextSync />
                  <ItemsPage
                    onOpenAddItem={handleOpenAddItem}
                    onOpenEditItem={handleOpenEditItem}
                    onOpenPOSync={() => setIsPOSyncOpen(true)}
                  />
                </>
              }
            />

            <Route
              path="/po-sync"
              element={
                <>
                  <RouterContextSync />
                  <POSyncPage />
                </>
              }
            />

            <Route
              path="/users"
              element={
                <>
                  <RouterContextSync />
                  <ProtectedUsersRoute />
                </>
              }
            />

            <Route path="*" element={<Navigate to="/projects" replace />} />
          </Routes>
          </Suspense>
        </main>
      </div>


      {/* Modals */}
      <CreateProjectModal
        project={editingProject}
        isOpen={isCreateProjectOpen}
        onClose={() => {
          setIsCreateProjectOpen(false);
          setEditingProject(null);
        }}
      />

      <ManageMembersModal
        project={manageMembersProject}
        isOpen={!!manageMembersProject}
        onClose={() => setManageMembersProject(null)}
      />

      <InventoryItemModal
        item={editingItem}
        defaultProjectId={defaultItemProjectId}
        isOpen={isItemModalOpen}
        onClose={() => setIsItemModalOpen(false)}
      />

      <POSyncModal
        isOpen={isPOSyncOpen}
        onClose={() => setIsPOSyncOpen(false)}
      />

      <LogoutModal
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
        onConfirm={handleConfirmLogout}
        isLoading={isLoggingOut}
      />

      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onOpen={() => setIsCommandPaletteOpen(true)}
        onOpenCreateProject={handleOpenCreateProject}
        onOpenAddItem={handleOpenAddItem}
        onOpenPOSync={() => setIsPOSyncOpen(true)}
        onOpenEditItem={handleOpenEditItem}
        onOpenEditProject={handleOpenEditProject}
      />
    </div>
  );
};

const AuthGuard: React.FC = () => {
  const { user, isAuthenticated, isLoading, setupRequired } = useAuth();

  if (isLoading) {
    return <AuthLoadingScreen />;
  }

  if (setupRequired) {
    return <BootstrapSetupModal />;
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  if (user?.mustChangePassword) {
    return <ForcePasswordChangeModal />;
  }

  // Check module access
  if (user && !user.hasImsAccess && !user.isAdmin) {
    return <AccessDeniedView />;
  }

  return (
    <InventoryProvider>
      <MainLayout />
    </InventoryProvider>
  );
};

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AuthGuard />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
