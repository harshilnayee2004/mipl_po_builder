import React, { createContext, useContext, useState, useEffect } from 'react';
import type { PurchaseOrder, Vendor, Product, Reminder, ActivityLog, CompanySettings, POStatus } from '../types';
import { 
  initialVendors, 
  initialProducts, 
  initialReminders, 
  initialActivityLogs, 
  initialPurchaseOrders,
  defaultCompanySettings 
} from '../services/mockData';
import { reminderApi } from '../services/apiService';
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
  toasts: Toast[];
  
  // Actions
  showToast: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  removeToast: (id: string) => void;
  
  // PO actions
  createPurchaseOrder: (po: Omit<PurchaseOrder, 'id' | 'createdAt' | 'updatedAt'>) => PurchaseOrder;
  updatePurchaseOrder: (id: string, po: Partial<PurchaseOrder>) => void;
  deletePurchaseOrder: (id: string) => void;
  updatePOStatus: (id: string, status: POStatus) => void;
  
  // Vendor actions
  addVendor: (vendor: Omit<Vendor, 'id' | 'totalOrders' | 'totalSpent'>) => void;
  updateVendor: (id: string, vendor: Partial<Vendor>) => void;
  
  // Product actions
  addProduct: (product: Omit<Product, 'id'>) => void;
  updateProduct: (id: string, product: Partial<Product>) => void;

  // Reminder actions
  addReminder: (reminder: Omit<Reminder, 'id' | 'createdAt' | 'status'>) => void;
  toggleReminderStatus: (id: string) => void;
  deleteReminder: (id: string) => void;
  
  // Settings
  updateSettings: (settings: Partial<CompanySettings>) => void;
  
  // Helpers
  generateNextPONumber: () => string;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>(() => {
    const saved = localStorage.getItem('pf_purchase_orders');
    return saved ? JSON.parse(saved) : initialPurchaseOrders;
  });

  const [vendors, setVendors] = useState<Vendor[]>(() => {
    const saved = localStorage.getItem('pf_vendors');
    return saved ? JSON.parse(saved) : initialVendors;
  });

  const [products, setProducts] = useState<Product[]>(() => {
    const saved = localStorage.getItem('pf_products');
    return saved ? JSON.parse(saved) : initialProducts;
  });

  const [reminders, setReminders] = useState<Reminder[]>(() => {
    const saved = localStorage.getItem('pf_reminders');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed.filter(r => !r.id?.startsWith('rem-')) : [];
      } catch (_e) {
        return [];
      }
    }
    return [];
  });

  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>(() => {
    const saved = localStorage.getItem('pf_activity_logs');
    return saved ? JSON.parse(saved) : initialActivityLogs;
  });

  const [companySettings, setCompanySettings] = useState<CompanySettings>(() => {
    const saved = localStorage.getItem('pf_settings');
    return saved ? JSON.parse(saved) : defaultCompanySettings;
  });

  const [toasts, setToasts] = useState<Toast[]>([]);

  // Force light mode on document
  useEffect(() => {
    document.documentElement.classList.remove('dark');
  }, []);

  // Load reminders from backend API on mount
  useEffect(() => {
    let isMounted = true;
    reminderApi.getReminders().then(data => {
      if (isMounted && Array.isArray(data)) {
        const realData = data.filter(r => !r.id?.startsWith('rem-'));
        setReminders(realData);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  // Sync to LocalStorage

  useEffect(() => {
    localStorage.setItem('pf_purchase_orders', JSON.stringify(purchaseOrders));
  }, [purchaseOrders]);

  useEffect(() => {
    localStorage.setItem('pf_vendors', JSON.stringify(vendors));
  }, [vendors]);

  useEffect(() => {
    localStorage.setItem('pf_products', JSON.stringify(products));
  }, [products]);

  useEffect(() => {
    localStorage.setItem('pf_reminders', JSON.stringify(reminders));
  }, [reminders]);

  useEffect(() => {
    localStorage.setItem('pf_activity_logs', JSON.stringify(activityLogs));
  }, [activityLogs]);

  useEffect(() => {
    localStorage.setItem('pf_settings', JSON.stringify(companySettings));
  }, [companySettings]);

  const showToast = (message: string, type: 'success' | 'error' | 'info' | 'warning' = 'info') => {
    shadcnToast.add({
      title: type.charAt(0).toUpperCase() + type.slice(1),
      description: message,
      type: type
    });
  };

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  const generateNextPONumber = (): string => {
    const year = new Date().getFullYear();
    const nextYearShort = String(year + 1).slice(-2);
    const count = purchaseOrders.length + 1;
    const numPadded = String(count).padStart(3, '0');
    return `MIPL/PO/${year}-${nextYearShort}/GEN/${numPadded}`;
  };

  const createPurchaseOrder = (poData: Omit<PurchaseOrder, 'id' | 'createdAt' | 'updatedAt'>): PurchaseOrder => {
    const now = new Date().toISOString();
    const newId = 'po_' + Date.now();
    const newPO: PurchaseOrder = {
      ...poData,
      id: newId,
      createdAt: now,
      updatedAt: now,
    };

    setPurchaseOrders(prev => [newPO, ...prev]);

    // Log Activity
    const newLog: ActivityLog = {
      id: 'log_' + Date.now(),
      poId: newId,
      poNumber: newPO.poNumber,
      timestamp: now,
      action: 'Created',
      actor: newPO.createdBy || 'System User',
      details: `Created Purchase Order for ${newPO.vendorName} worth ₹${newPO.grandTotal.toLocaleString()}`
    };
    setActivityLogs(prev => [newLog, ...prev]);

    // Update Vendor stats
    setVendors(prev => prev.map(v => {
      if (v.id === newPO.vendorId) {
        return {
          ...v,
          totalOrders: v.totalOrders + 1,
          totalSpent: v.totalSpent + newPO.grandTotal
        };
      }
      return v;
    }));

    showToast(`Purchase Order ${newPO.poNumber} created successfully!`, 'success');
    return newPO;
  };

  const updatePurchaseOrder = (id: string, poData: Partial<PurchaseOrder>) => {
    const now = new Date().toISOString();
    setPurchaseOrders(prev => prev.map(po => {
      if (po.id === id) {
        const updated = { ...po, ...poData, updatedAt: now };
        
        // Log activity
        const newLog: ActivityLog = {
          id: 'log_' + Date.now(),
          poId: id,
          poNumber: updated.poNumber,
          timestamp: now,
          action: 'Edited',
          actor: 'System User',
          details: `Updated Purchase Order details.`
        };
        setActivityLogs(logs => [newLog, ...logs]);

        return updated;
      }
      return po;
    }));
    showToast('Purchase Order updated.', 'info');
  };

  const deletePurchaseOrder = (id: string) => {
    const target = purchaseOrders.find(p => p.id === id);
    if (target) {
      setPurchaseOrders(prev => prev.filter(p => p.id !== id));
      showToast(`Purchase Order ${target.poNumber} deleted.`, 'warning');
    }
  };

  const updatePOStatus = (id: string, status: POStatus) => {
    const now = new Date().toISOString();
    setPurchaseOrders(prev => prev.map(po => {
      if (po.id === id) {
        const updated = { ...po, status, updatedAt: now };
        const actionType = status === 'Approved' ? 'Approved' : status === 'Sent' ? 'Sent' : 'Status Changed';
        const newLog: ActivityLog = {
          id: 'log_' + Date.now(),
          poId: id,
          poNumber: po.poNumber,
          timestamp: now,
          action: actionType as any,
          actor: 'System User',
          details: `Status changed to ${status}`
        };
        setActivityLogs(logs => [newLog, ...logs]);
        return updated;
      }
      return po;
    }));
    showToast(`PO status updated to ${status}`, 'success');
  };

  const addVendor = (vendorData: Omit<Vendor, 'id' | 'totalOrders' | 'totalSpent'>) => {
    const newVendor: Vendor = {
      ...vendorData,
      id: 'v_' + Date.now(),
      totalOrders: 0,
      totalSpent: 0
    };
    setVendors(prev => [newVendor, ...prev]);
    showToast(`Vendor ${newVendor.name} added.`, 'success');
  };

  const updateVendor = (id: string, data: Partial<Vendor>) => {
    setVendors(prev => prev.map(v => v.id === id ? { ...v, ...data } : v));
    showToast('Vendor information updated.', 'info');
  };

  const addProduct = (productData: Omit<Product, 'id'>) => {
    const newProduct: Product = {
      ...productData,
      id: 'p_' + Date.now()
    };
    setProducts(prev => [newProduct, ...prev]);
    showToast(`Product ${newProduct.name} added to catalog.`, 'success');
  };

  const updateProduct = (id: string, data: Partial<Product>) => {
    setProducts(prev => prev.map(p => p.id === id ? { ...p, ...data } : p));
    showToast('Product updated.', 'info');
  };

  const addReminder = async (reminderData: Omit<Reminder, 'id' | 'createdAt' | 'status'>) => {
    const payload = {
      ...reminderData,
      createdAt: new Date().toISOString(),
      status: 'Pending' as const,
    };

    // Call backend API
    const apiReminder = await reminderApi.createReminder(payload);

    const newReminder: Reminder = apiReminder || {
      ...payload,
      id: 'rem_' + Date.now(),
    };

    setReminders(prev => [newReminder, ...prev]);

    if (reminderData.poId && reminderData.poNumber) {
      const newLog: ActivityLog = {
        id: 'log_' + Date.now(),
        poId: reminderData.poId,
        poNumber: reminderData.poNumber,
        timestamp: new Date().toISOString(),
        action: 'Reminder Created',
        actor: 'System User',
        details: `Reminder added: "${newReminder.title}"`
      };
      setActivityLogs(prev => [newLog, ...prev]);
    }

    showToast('Reminder scheduled.', 'success');
  };

  const toggleReminderStatus = async (id: string) => {
    const target = reminders.find(r => r.id === id);
    if (!target) return;
    const nextStatus = target.status === 'Completed' ? 'Pending' : 'Completed';

    // Optimistic UI update
    setReminders(prev => prev.map(r => r.id === id ? { ...r, status: nextStatus } : r));

    // Call backend API
    await reminderApi.updateReminder(id, { status: nextStatus });

    if (nextStatus === 'Completed' && target.poId && target.poNumber) {
      const newLog: ActivityLog = {
        id: 'log_' + Date.now(),
        poId: target.poId,
        poNumber: target.poNumber,
        timestamp: new Date().toISOString(),
        action: 'Reminder Completed',
        actor: 'System User',
        details: `Reminder completed: "${target.title}"`
      };
      setActivityLogs(logs => [newLog, ...logs]);
    }
  };

  const deleteReminder = async (id: string) => {
    setReminders(prev => prev.filter(r => r.id !== id));
    showToast('Reminder removed.', 'info');
    await reminderApi.deleteReminder(id);
  };

  const updateSettings = (data: Partial<CompanySettings>) => {
    setCompanySettings(prev => ({ ...prev, ...data }));
    showToast('Company settings updated.', 'success');
  };

  return (
    <AppContext.Provider value={{
      purchaseOrders,
      vendors,
      products,
      reminders,
      activityLogs,
      companySettings,
      toasts,
      showToast,
      removeToast,
      createPurchaseOrder,
      updatePurchaseOrder,
      deletePurchaseOrder,
      updatePOStatus,
      addVendor,
      updateVendor,
      addProduct,
      updateProduct,
      addReminder,
      toggleReminderStatus,
      deleteReminder,
      updateSettings,
      generateNextPONumber
    }}>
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
