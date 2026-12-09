import type {
  Reminder,
  PurchaseOrder,
  Vendor,
  Product,
  CompanySettings,
  ActivityLog,
  POStatus,
} from '../types';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

let sessionExpiredHandled = false;

/**
 * Phase 6A step 2: on a 401 from an authenticated endpoint (expired/invalid
 * token), log out cleanly and reload to the login screen — once, even when
 * several requests fail together.
 */
function handleSessionExpired() {
  if (sessionExpiredHandled) return;
  sessionExpiredHandled = true;
  fetch(`${API_BASE_URL}/auth/logout`, { method: 'POST', credentials: 'include' })
    .catch(() => undefined)
    .finally(() => {
      window.location.href = '/';
    });
}

async function fetchApi<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (response.status === 401 && !path.startsWith('/auth/')) {
    handleSessionExpired();
  }

  const json = await response.json();
  if (!response.ok || json.success === false) {
    throw new Error(json.error || `Request failed (${response.status})`);
  }

  return json.data as T;
}

export const reminderApi = {
  async getReminders(): Promise<Reminder[]> {
    return fetchApi<Reminder[]>('/reminders');
  },

  async createReminder(reminderData: Partial<Reminder>): Promise<Reminder> {
    const payload = { ...reminderData };
    if (payload.id && payload.id.startsWith('rem_')) {
      delete payload.id;
    }
    return fetchApi<Reminder>('/reminders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateReminder(id: string, reminderData: Partial<Reminder>): Promise<Reminder> {
    return fetchApi<Reminder>(`/reminders/${id}`, {
      method: 'PUT',
      body: JSON.stringify(reminderData),
    });
  },

  async deleteReminder(id: string): Promise<void> {
    await fetchApi(`/reminders/${id}`, {
      method: 'DELETE',
    });
  },
};

export interface ProjectOption {
  id: string;
  name: string;
  code: string;
}

export const purchaseOrderApi = {
  async list(): Promise<PurchaseOrder[]> {
    return fetchApi<PurchaseOrder[]>('/purchase-orders');
  },

  async getProjectOptions(): Promise<ProjectOption[]> {
    return fetchApi<ProjectOption[]>('/purchase-orders/project-options');
  },

  async get(id: string): Promise<PurchaseOrder> {
    return fetchApi<PurchaseOrder>(`/purchase-orders/${id}`);
  },

  async getActivityLogs(): Promise<ActivityLog[]> {
    return fetchApi<ActivityLog[]>('/purchase-orders/activity-logs');
  },

  async create(po: Omit<PurchaseOrder, 'id' | 'createdAt' | 'updatedAt'>): Promise<PurchaseOrder> {
    return fetchApi<PurchaseOrder>('/purchase-orders', {
      method: 'POST',
      body: JSON.stringify(po),
    });
  },

  async update(id: string, po: Partial<PurchaseOrder>): Promise<PurchaseOrder> {
    return fetchApi<PurchaseOrder>(`/purchase-orders/${id}`, {
      method: 'PUT',
      body: JSON.stringify(po),
    });
  },

  async updateStatus(id: string, status: POStatus): Promise<PurchaseOrder> {
    return fetchApi<PurchaseOrder>(`/purchase-orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  async remove(id: string): Promise<void> {
    await fetchApi(`/purchase-orders/${id}`, {
      method: 'DELETE',
    });
  },

  async receiveGoods(
    id: string,
    payload: {
      receivedDate?: string;
      notes?: string;
      lines: Array<{ poItemId: string; qtyReceived: number }>;
    }
  ): Promise<{ grn: any; purchaseOrder: PurchaseOrder }> {
    return fetchApi<{ grn: any; purchaseOrder: PurchaseOrder }>(`/purchase-orders/${id}/receipts`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};

export const vendorApi = {
  async list(params?: { search?: string; status?: string; page?: number; limit?: number }): Promise<Vendor[]> {
    const qs = new URLSearchParams();
    if (params?.search) qs.append('search', params.search);
    if (params?.status) qs.append('status', params.status);
    if (params?.page !== undefined) qs.append('page', String(params.page));
    if (params?.limit !== undefined) qs.append('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return fetchApi<Vendor[]>(`/vendors${suffix}`);
  },

  async listDetailed(params: { search?: string; status?: string; page?: number; limit?: number }): Promise<{
    data: Vendor[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const qs = new URLSearchParams();
    if (params.search) qs.append('search', params.search);
    if (params.status) qs.append('status', params.status);
    qs.append('page', String(params.page ?? 1));
    qs.append('limit', String(params.limit ?? 25));
    const response = await fetch(`${API_BASE_URL}/vendors?${qs.toString()}`, { credentials: 'include' });
    if (response.status === 401) handleSessionExpired();
    const json = await response.json();
    if (!response.ok || json.success === false) {
      throw new Error(json.error || `Request failed (${response.status})`);
    }
    return json;
  },

  async get(id: string): Promise<Vendor> {
    return fetchApi<Vendor>(`/vendors/${id}`);
  },

  async dataIssues(): Promise<{
    missingOrInvalid: Array<Vendor & { issues: string[] }>;
    duplicates: Array<{ type: 'gstin' | 'name'; key: string; vendors: Array<Pick<Vendor, 'id' | 'name' | 'code' | 'gstin' | 'state'>> }>;
  }> {
    return fetchApi(`/vendors/data-issues`);
  },

  async deactivate(id: string): Promise<Vendor> {
    return fetchApi<Vendor>(`/vendors/${id}`, { method: 'DELETE' });
  },

  async create(vendor: Omit<Vendor, 'id' | 'totalOrders' | 'totalSpent'>): Promise<Vendor> {
    return fetchApi<Vendor>('/vendors', {
      method: 'POST',
      body: JSON.stringify(vendor),
    });
  },

  async update(id: string, data: Partial<Vendor>): Promise<Vendor> {
    return fetchApi<Vendor>(`/vendors/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
};

export const productApi = {
  async list(params?: { search?: string; includeInactive?: boolean }): Promise<Product[]> {
    const qs = new URLSearchParams();
    if (params?.search) qs.append('search', params.search);
    if (params?.includeInactive) qs.append('includeInactive', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return fetchApi<Product[]>(`/products${suffix}`);
  },

  async deactivate(id: string): Promise<Product> {
    return fetchApi<Product>(`/products/${id}`, { method: 'DELETE' });
  },

  async create(product: Omit<Product, 'id'>): Promise<Product> {
    return fetchApi<Product>('/products', {
      method: 'POST',
      body: JSON.stringify(product),
    });
  },

  async update(id: string, data: Partial<Product>): Promise<Product> {
    return fetchApi<Product>(`/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
};

export interface ImportLocalPayload {
  vendors?: unknown[];
  products?: unknown[];
  purchaseOrders?: unknown[];
  reminders?: unknown[];
  settings?: unknown | null;
}

export interface ImportLocalCounts {
  vendors: number;
  products: number;
  purchaseOrders: number;
  reminders: number;
  settings: number;
}

export interface ImportLocalResult {
  imported: ImportLocalCounts;
  skipped: ImportLocalCounts;
}

export const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

export function resolveSettingsLogoSrc(settings?: Pick<CompanySettings, 'hasLogo' | 'logoUrl' | 'updatedAt'> | null): string | null {
  if (!settings || settings.hasLogo === false || !settings.logoUrl) return null;
  const raw = settings.logoUrl;
  const resolved = raw.startsWith('/api/') ? `${API_ORIGIN}${raw}` : raw;
  if (settings.updatedAt) {
    const sep = resolved.includes('?') ? '&' : '?';
    return `${resolved}${sep}v=${encodeURIComponent(settings.updatedAt)}`;
  }
  return resolved;
}

export const settingsApi = {
  async get(): Promise<CompanySettings> {
    return fetchApi<CompanySettings>('/settings');
  },

  async update(settings: Partial<CompanySettings>): Promise<CompanySettings> {
    return fetchApi<CompanySettings>('/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
  },

  async uploadLogo(file: File): Promise<CompanySettings> {
    const form = new FormData();
    form.append('logo', file);
    const response = await fetch(`${API_BASE_URL}/settings/logo`, {
      method: 'POST',
      credentials: 'include',
      body: form,
    });
    if (response.status === 401) handleSessionExpired();
    const json = await response.json();
    if (!response.ok || json.success === false) {
      throw new Error(json.error || `Request failed (${response.status})`);
    }
    return json.data as CompanySettings;
  },

  async deleteLogo(): Promise<CompanySettings> {
    return fetchApi<CompanySettings>('/settings/logo', {
      method: 'DELETE',
    });
  },
};

export interface AuditLogEntry {
  id: string;
  userId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  before: unknown;
  after: unknown;
  ip: string | null;
  createdAt: string;
  user?: { id: string; name: string; email: string } | null;
}

export interface AuditLogListResult {
  data: AuditLogEntry[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export const auditLogApi = {
  async list(params: {
    userId?: string;
    action?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: number;
    limit?: number;
  }): Promise<AuditLogListResult> {
    const qs = new URLSearchParams();
    if (params.userId) qs.append('userId', params.userId);
    if (params.action) qs.append('action', params.action);
    if (params.dateFrom) qs.append('dateFrom', params.dateFrom);
    if (params.dateTo) qs.append('dateTo', params.dateTo);
    qs.append('page', String(params.page ?? 1));
    qs.append('limit', String(params.limit ?? 25));

    const response = await fetch(`${API_BASE_URL}/audit-logs?${qs.toString()}`, {
      credentials: 'include',
    });
    if (response.status === 401) handleSessionExpired();
    const json = await response.json();
    if (!response.ok || json.success === false) {
      throw new Error(json.error || `Request failed (${response.status})`);
    }
    return json as AuditLogListResult;
  },
};

export const importApi = {
  async importLocal(payload: ImportLocalPayload): Promise<ImportLocalResult> {
    return fetchApi<ImportLocalResult>('/import/local', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
