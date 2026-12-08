import React, { useState, useEffect } from 'react';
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

// Pages
import { ProjectsPage } from './pages/ProjectsPage';
import { ItemsPage } from './pages/ItemsPage';
import { POSyncPage } from './pages/POSyncPage';
import { UsersPage } from './pages/UsersPage';

// Modals
import { CreateProjectModal } from './components/modals/CreateProjectModal';
import { ManageMembersModal } from './components/modals/ManageMembersModal';
import { InventoryItemModal } from './components/modals/InventoryItemModal';
import { POSyncModal } from './components/modals/POSyncModal';
import { CommandPalette } from './components/layout/CommandPalette';
import type { Project, InventoryItem } from './types/inventory';
import { X, CheckCircle, AlertCircle, Info, AlertTriangle } from 'lucide-react';

const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useInventory();

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none max-w-sm w-full">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto p-4 rounded-xl shadow-lg border flex items-start gap-3 text-xs font-medium backdrop-blur-md animate-in slide-in-from-bottom-2 duration-200 ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : toast.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-900'
              : toast.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          {toast.type === 'success' && <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />}
          {toast.type === 'error' && <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />}
          {toast.type === 'warning' && <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />}
          {toast.type === 'info' && <Info className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />}

          <div className="flex-1 leading-snug font-medium">{toast.message}</div>

          <button onClick={() => removeToast(toast.id)} className="text-slate-400 hover:text-slate-700">
            <X className="w-3.5 h-3.5" />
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
        onOpenSearch={() => setIsCommandPaletteOpen(true)}
      />

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header
          onRequestLogout={() => setIsLogoutModalOpen(true)}
        />


        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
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
