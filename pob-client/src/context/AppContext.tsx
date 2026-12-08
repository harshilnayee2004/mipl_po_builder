import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { PurchaseOrder, Vendor, Product, Reminder, ActivityLog, CompanySettings, POStatus } from '../types';
import { defaultCompanySettings } from '../services/mockData';
import {
  reminderApi,
  purchaseOrderApi,
  vendorApi,
  productApi,
  settingsApi,
  type ProjectOption,
} from '../services/apiService';
import { useAuth } from './AuthContext';
import { toast as shadcnToast } from '../components/ui/toast';

interface Toast {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  message: string;
}

interface AppContextType {
  purchaseOrders: PurchaseOrder[];
  vendors: Vendor[];
  products: Product[];
  reminders: Reminder[];
  activityLogs: ActivityLog[];
  companySettings: CompanySettings;
  projectOptions: ProjectOption[];
  toasts: Toast[];
  isLoading: boolean;
  error: string | null;
  refreshData: () => Promise<void>;

  // Actions
  showToast: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  removeToast: (id: string) => void;

  // PO actions
  createPurchaseOrder: (po: Omit<PurchaseOrder, 'id' | 'createdAt' | 'updatedAt'>) => Promise<PurchaseOrder>;
  updatePurchaseOrder: (id: string, po: Partial<PurchaseOrder>) => Promise<PurchaseOrder>;
  deletePurchaseOrder: (id: string) => Promise<void>;
  updatePOStatus: (id: string, status: POStatus) => Promise<void>;
  receiveGoods: (
    poId: string,
    payload: {
      receivedDate?: string;
      notes?: string;
      lines: Array<{ poItemId: string; qtyReceived: number }>;
    }
  ) => Promise<{ grn: any; purchaseOrder: PurchaseOrder }>;

  // Vendor actions
  addVendor: (vendor: Omit<Vendor, 'id' | 'totalOrders' | 'totalSpent'>) => Promise<Vendor>;
  updateVendor: (id: string, vendor: Partial<Vendor>) => Promise<void>;

  // Product actions
  addProduct: (product: Omit<Product, 'id'>) => Promise<Product>;
  updateProduct: (id: string, product: Partial<Product>) => Promise<void>;

  // Reminder actions
  addReminder: (reminder: Omit<Reminder, 'id' | 'createdAt' | 'status'>) => Promise<void>;
  toggleReminderStatus: (id: string) => Promise<void>;
  deleteReminder: (id: string) => Promise<void>;

  // Settings
  updateSettings: (settings: Partial<CompanySettings>) => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated } = useAuth();

  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [companySettings, setCompanySettings] = useState<CompanySettings>(defaultCompanySettings);
  const [projectOptions, setProjectOptions] = useState<ProjectOption[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Force light mode on document
  useEffect(() => {
    document.documentElement.classList.remove('dark');
  }, []);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' | 'warning' = 'info') => {
    shadcnToast.add({
      title: type.charAt(0).toUpperCase() + type.slice(1),
      description: message,
      type,
    });
  }, []);

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const refreshData = useCallback(async () => {
    if (!isAuthenticated || !user || user.mustChangePassword || (!user.hasPoAccess && !user.isAdmin)) {
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const [poList, vendorList, productList, reminderList, logList, settingsData, projectOpts] = await Promise.all([
        purchaseOrderApi.list(),
        vendorApi.list(),
        productApi.list(),
        reminderApi.getReminders(),
        purchaseOrderApi.getActivityLogs(),
        settingsApi.get(),
        purchaseOrderApi.getProjectOptions(),
      ]);

      setPurchaseOrders(poList);
      setVendors(vendorList);
      setProducts(productList);
      setReminders(reminderList);
      setActivityLogs(logList);
      setProjectOptions(projectOpts);
      if (settingsData) {
        setCompanySettings(settingsData);
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to load PO Builder data from server.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user, showToast]);

  useEffect(() => {
    if (isAuthenticated && user && !user.mustChangePassword && (user.hasPoAccess || user.isAdmin)) {
      refreshData();
    } else {
      setPurchaseOrders([]);
      setVendors([]);
      setProducts([]);
      setReminders([]);
      setActivityLogs([]);
      setProjectOptions([]);
      setError(null);
    }
  }, [isAuthenticated, user, refreshData]);

  const createPurchaseOrder = async (
    poData: Omit<PurchaseOrder, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<PurchaseOrder> => {
    try {
      const created = await purchaseOrderApi.create(poData);
      setPurchaseOrders((prev) => [created, ...prev]);

      // Refresh vendors and activity logs so server-computed totals and real actor logs stay synced
      const [vendorList, logList] = await Promise.all([
        vendorApi.list(),
        purchaseOrderApi.getActivityLogs(),
      ]);
      setVendors(vendorList);
      setActivityLogs(logList);

      showToast(`Purchase Order ${created.poNumber} saved (${created.status})!`, 'success');
      return created;
    } catch (err: any) {
      const msg = err?.message || 'Failed to save Purchase Order';
      showToast(msg, 'error');
      throw err;
    }
  };

  const updatePurchaseOrder = async (
    id: string,
    poData: Partial<PurchaseOrder>
  ): Promise<PurchaseOrder> => {
    try {
      const updated = await purchaseOrderApi.update(id, poData);
      setPurchaseOrders((prev) => prev.map((po) => (po.id === id ? updated : po)));

      const [vendorList, logList] = await Promise.all([
        vendorApi.list(),
        purchaseOrderApi.getActivityLogs(),
      ]);
      setVendors(vendorList);
      setActivityLogs(logList);

      showToast(`Purchase Order ${updated.poNumber} updated.`, 'info');
      return updated;
    } catch (err: any) {
      const msg = err?.message || 'Failed to update Purchase Order';
      showToast(msg, 'error');
      throw err;
    }
  };

  const deletePurchaseOrder = async (id: string): Promise<void> => {
    try {
      const target = purchaseOrders.find((p) => p.id === id);
      await purchaseOrderApi.remove(id);
      setPurchaseOrders((prev) => prev.filter((p) => p.id !== id));

      const [vendorList, logList] = await Promise.all([
        vendorApi.list(),
        purchaseOrderApi.getActivityLogs(),
      ]);
      setVendors(vendorList);
      setActivityLogs(logList);

      showToast(`Purchase Order ${target?.poNumber || id} deleted.`, 'warning');
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete Purchase Order', 'error');
    }
  };

  const updatePOStatus = async (id: string, status: POStatus): Promise<void> => {
    try {
      const updated = await purchaseOrderApi.updateStatus(id, status);
      setPurchaseOrders((prev) => prev.map((po) => (po.id === id ? updated : po)));

      const [vendorList, logList] = await Promise.all([
        vendorApi.list(),
        purchaseOrderApi.getActivityLogs(),
      ]);
      setVendors(vendorList);
      setActivityLogs(logList);

      showToast(`PO status updated to ${status}`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to update PO status', 'error');
    }
  };

  const receiveGoods = async (
    poId: string,
    payload: {
      receivedDate?: string;
      notes?: string;
      lines: Array<{ poItemId: string; qtyReceived: number }>;
    }
  ) => {
    try {
      const res = await purchaseOrderApi.receiveGoods(poId, payload);
      setPurchaseOrders((prev) =>
        prev.map((po) => (po.id === poId ? res.purchaseOrder : po))
      );
      const logList = await purchaseOrderApi.getActivityLogs();
      setActivityLogs(logList);
      showToast(
        `Recorded ${res.grn.grnNumber} (${res.purchaseOrder.status})`,
        'success'
      );
      return res;
    } catch (err: any) {
      showToast(err?.message || 'Failed to record goods receipt', 'error');
      throw err;
    }
  };

  const addVendor = async (
    vendorData: Omit<Vendor, 'id' | 'totalOrders' | 'totalSpent'>
  ): Promise<Vendor> => {
    try {
      const created = await vendorApi.create(vendorData);
      setVendors((prev) => [created, ...prev]);
      showToast(`Vendor ${created.name} added.`, 'success');
      return created;
    } catch (err: any) {
      showToast(err?.message || 'Failed to add vendor', 'error');
      throw err;
    }
  };

  const updateVendor = async (id: string, data: Partial<Vendor>): Promise<void> => {
    try {
      const updated = await vendorApi.update(id, data);
      setVendors((prev) => prev.map((v) => (v.id === id ? updated : v)));
      showToast('Vendor information updated.', 'info');
    } catch (err: any) {
      showToast(err?.message || 'Failed to update vendor', 'error');
    }
  };

  const addProduct = async (productData: Omit<Product, 'id'>): Promise<Product> => {
    try {
      const created = await productApi.create(productData);
      setProducts((prev) => [created, ...prev]);
      showToast(`Product ${created.name} added to catalog.`, 'success');
      return created;
    } catch (err: any) {
      showToast(err?.message || 'Failed to add product', 'error');
      throw err;
    }
  };

  const updateProduct = async (id: string, data: Partial<Product>): Promise<void> => {
    try {
      const updated = await productApi.update(id, data);
      setProducts((prev) => prev.map((p) => (p.id === id ? updated : p)));
      showToast('Product updated.', 'info');
    } catch (err: any) {
      showToast(err?.message || 'Failed to update product', 'error');
    }
  };

  const addReminder = async (reminderData: Omit<Reminder, 'id' | 'createdAt' | 'status'>) => {
    try {
      const created = await reminderApi.createReminder({
        ...reminderData,
        status: 'Pending',
      });
      setReminders((prev) => [created, ...prev]);
      showToast('Reminder scheduled.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to schedule reminder', 'error');
    }
  };

  const toggleReminderStatus = async (id: string) => {
    const target = reminders.find((r) => r.id === id);
    if (!target) return;
    const nextStatus = target.status === 'Completed' ? 'Pending' : 'Completed';

    try {
      const updated = await reminderApi.updateReminder(id, { status: nextStatus });
      setReminders((prev) => prev.map((r) => (r.id === id ? updated : r)));
    } catch (err: any) {
      showToast(err?.message || 'Failed to update reminder', 'error');
    }
  };

  const deleteReminder = async (id: string) => {
    try {
      await reminderApi.deleteReminder(id);
      setReminders((prev) => prev.filter((r) => r.id !== id));
      showToast('Reminder removed.', 'info');
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete reminder', 'error');
    }
  };

  const updateSettings = async (data: Partial<CompanySettings>) => {
    try {
      const updated = await settingsApi.update(data);
      setCompanySettings(updated);
      showToast('Company settings updated.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to update company settings', 'error');
    }
  };

  return (
    <AppContext.Provider
      value={{
        purchaseOrders,
        vendors,
        products,
        reminders,
        activityLogs,
        companySettings,
        projectOptions,
        toasts,
        isLoading,
        error,
        refreshData,
        showToast,
        removeToast,
        createPurchaseOrder,
        updatePurchaseOrder,
        deletePurchaseOrder,
        updatePOStatus,
        receiveGoods,
        addVendor,
        updateVendor,
        addProduct,
        updateProduct,
        addReminder,
        toggleReminderStatus,
        deleteReminder,
        updateSettings,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
