import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { Project, InventoryItem, User } from '../types/inventory';
import { inventoryApi } from '../services/inventoryApi';
import { useAuth } from './AuthContext';

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
}

interface InventoryContextType {
  projects: Project[];
  items: InventoryItem[];
  usersList: User[];
  selectedProjectId: string | null; // null = General Items, 'ALL' = All Items, string = Specific Project
  activeTab: 'projects' | 'items' | 'po-sync' | 'users';
  searchQuery: string;
  isLoadingProjects: boolean;
  isLoadingItems: boolean;
  projectsError: string | null;
  itemsError: string | null;
  toasts: ToastMessage[];

  // Actions
  setActiveTab: (tab: 'projects' | 'items' | 'po-sync' | 'users') => void;
  setSelectedProjectId: (id: string | null) => void;
  setSearchQuery: (query: string) => void;
  showToast: (message: string, type?: ToastMessage['type']) => void;
  removeToast: (id: string) => void;

  // Refreshes
  refreshProjects: () => Promise<void>;
  refreshItems: (params?: { projectId?: string; isGeneral?: boolean }) => Promise<void>;
  refreshUsers: () => Promise<void>;

  // RBAC Helpers
  getUserProjectRole: (projectId?: string | null) => 'TL' | 'EDITOR' | 'VIEWER' | null;
  canEditProject: (projectId?: string | null) => boolean;
}

const InventoryContext = createContext<InventoryContextType | undefined>(undefined);

export const InventoryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();

  const [projects, setProjects] = useState<Project[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [usersList, setUsersList] = useState<User[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>('ALL');
  const [activeTab, setActiveTab] = useState<'projects' | 'items' | 'po-sync' | 'users'>('projects');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [isLoadingProjects, setIsLoadingProjects] = useState<boolean>(false);
  const [isLoadingItems, setIsLoadingItems] = useState<boolean>(false);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [itemsError, setItemsError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((message: string, type: ToastMessage['type'] = 'info') => {
    const id = 'toast_' + Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      removeToast(id);
    }, 4000);
  }, [removeToast]);

  const refreshProjects = useCallback(async () => {
    if (!user || (!user.hasImsAccess && !user.isAdmin)) return;
    setIsLoadingProjects(true);
    setProjectsError(null);
    try {
      const data = await inventoryApi.getProjects();
      setProjects(data);
    } catch (err: any) {
      const msg = err.message || 'Failed to load projects';
      setProjectsError(msg);
      showToast(msg, 'error');
    } finally {
      setIsLoadingProjects(false);
    }
  }, [user, showToast]);

  const refreshItems = useCallback(
    async (params?: { projectId?: string; isGeneral?: boolean }) => {
      if (!user || (!user.hasImsAccess && !user.isAdmin)) return;
      setIsLoadingItems(true);
      setItemsError(null);
      try {
        const queryParams: any = {};
        if (params?.projectId) queryParams.projectId = params.projectId;
        if (params?.isGeneral) queryParams.isGeneral = true;
        if (searchQuery) queryParams.search = searchQuery;

        const data = await inventoryApi.getItems(queryParams);
        setItems(data);
      } catch (err: any) {
        const msg = err.message || 'Failed to load inventory items';
        setItemsError(msg);
        showToast(msg, 'error');
      } finally {
        setIsLoadingItems(false);
      }
    },
    [user, searchQuery, showToast]
  );

  const refreshUsers = useCallback(async () => {
    if (!user || !user.isAdmin) return;
    try {
      const data = await inventoryApi.getUsers();
      setUsersList(data);
    } catch (err: any) {
      console.error('[InventoryContext] Error fetching users:', err);
    }
  }, [user]);

  useEffect(() => {
    if (user && (user.hasImsAccess || user.isAdmin)) {
      refreshProjects();
      refreshItems();
      if (user.isAdmin) {
        refreshUsers();
      }
    }
  }, [user, refreshProjects, refreshItems, refreshUsers]);

  // RBAC Helper functions
  const getUserProjectRole = useCallback(
    (projectId?: string | null): 'TL' | 'EDITOR' | 'VIEWER' | null => {
      if (!user) return null;
      if (user.isAdmin) return 'EDITOR';
      if (!projectId) return user.hasImsAccess ? 'EDITOR' : null;

      const membership = user.projectMemberships?.find((m) => m.projectId === projectId);
      return membership ? membership.role : null;
    },
    [user]
  );

  const canEditProject = useCallback(
    (projectId?: string | null): boolean => {
      const role = getUserProjectRole(projectId);
      return role === 'EDITOR' || role === 'TL';
    },
    [getUserProjectRole]
  );

  return (
    <InventoryContext.Provider
      value={{
        projects,
        items,
        usersList,
        selectedProjectId,
        activeTab,
        searchQuery,
        isLoadingProjects,
        isLoadingItems,
        projectsError,
        itemsError,
        toasts,
        setActiveTab,
        setSelectedProjectId,
        setSearchQuery,
        showToast,
        removeToast,
        refreshProjects,
        refreshItems,
        refreshUsers,
        getUserProjectRole,
        canEditProject,
      }}
    >
      {children}
    </InventoryContext.Provider>
  );
};

export const useInventory = () => {
  const context = useContext(InventoryContext);
  if (!context) {
    throw new Error('useInventory must be used within an InventoryProvider');
  }
  return context;
};
