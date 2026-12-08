import type {
  UserProfile,
  User,
  Project,
  ProjectMember,
  InventoryItem,
  POSyncItemInput,
  StockMovement,
} from '../types/inventory';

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

async function fetchJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (res.status === 401 && !url.includes('/auth/')) {
    handleSessionExpired();
  }

  const json = await res.json();
  if (!res.ok || json.success === false) {
    throw new Error(json.error || `HTTP error ${res.status}`);
  }

  return json.data !== undefined ? json.data : json;
}

export const inventoryApi = {
  // Auth & Setup
  async checkSetupStatus(): Promise<{ setupRequired: boolean; userCount: number }> {
    const res = await fetch(`${API_BASE_URL}/auth/setup-status`, { credentials: 'include' });
    const json = await res.json();
    return json;
  },

  async performSetup(name: string, email: string, password: string): Promise<UserProfile> {
    const res = await fetchJson<{ user: UserProfile }>(`${API_BASE_URL}/auth/setup`, {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
    return res.user;
  },

  async getMe(): Promise<UserProfile> {
    const res = await fetchJson<{ user: UserProfile }>(`${API_BASE_URL}/auth/me`);
    return res.user;
  },

  // Users (Admin)
  async getUsers(): Promise<User[]> {
    return fetchJson<User[]>(`${API_BASE_URL}/users`);
  },

  async createUser(data: {
    name: string;
    email: string;
    password: string;
    isAdmin?: boolean;
    hasPoAccess?: boolean;
    hasImsAccess?: boolean;
    projectAssignments?: Array<{ projectId: string; role: 'TL' | 'EDITOR' | 'VIEWER' }>;
    adminPassword?: string;
  }): Promise<User> {
    return fetchJson<User>(`${API_BASE_URL}/users`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateUser(
    id: string,
    data: Partial<{
      name: string;
      email: string;
      password?: string;
      isAdmin?: boolean;
      hasPoAccess?: boolean;
      hasImsAccess?: boolean;
      adminPassword?: string;
    }>
  ): Promise<User> {
    return fetchJson<User>(`${API_BASE_URL}/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  // Projects
  async getProjects(): Promise<Project[]> {
    return fetchJson<Project[]>(`${API_BASE_URL}/projects`);
  },

  async getProject(id: string): Promise<Project> {
    return fetchJson<Project>(`${API_BASE_URL}/projects/${id}`);
  },

  async createProject(data: { name: string; code: string; description?: string }): Promise<Project> {
    return fetchJson<Project>(`${API_BASE_URL}/projects`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateProject(id: string, data: { name?: string; code?: string; description?: string }): Promise<Project> {
    return fetchJson<Project>(`${API_BASE_URL}/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteProject(id: string): Promise<void> {
    await fetchJson(`${API_BASE_URL}/projects/${id}`, {
      method: 'DELETE',
    });
  },

  async addOrUpdateMember(projectId: string, userId: string, role: 'TL' | 'EDITOR' | 'VIEWER'): Promise<ProjectMember> {
    return fetchJson<ProjectMember>(`${API_BASE_URL}/projects/${projectId}/members`, {
      method: 'POST',
      body: JSON.stringify({ userId, role }),
    });
  },


  async removeMember(projectId: string, userId: string): Promise<void> {
    await fetchJson(`${API_BASE_URL}/projects/${projectId}/members/${userId}`, {
      method: 'DELETE',
    });
  },

  // Inventory Items
  async getItems(params?: {
    projectId?: string;
    isGeneral?: boolean;
    search?: string;
    sourceType?: string;
    lowStock?: boolean;
  }): Promise<InventoryItem[]> {
    const query = new URLSearchParams();
    if (params?.projectId) query.append('projectId', params.projectId);
    if (params?.isGeneral) query.append('isGeneral', 'true');
    if (params?.search) query.append('search', params.search);
    if (params?.sourceType) query.append('sourceType', params.sourceType);
    if (params?.lowStock) query.append('lowStock', 'true');

    const queryString = query.toString();
    const url = `${API_BASE_URL}/inventory/items${queryString ? `?${queryString}` : ''}`;
    return fetchJson<InventoryItem[]>(url);
  },

  async getLowStockItems(params?: {
    projectId?: string;
    isGeneral?: boolean;
  }): Promise<InventoryItem[]> {
    const query = new URLSearchParams();
    if (params?.projectId) query.append('projectId', params.projectId);
    if (params?.isGeneral) query.append('isGeneral', 'true');
    const qs = query.toString();
    return fetchJson<InventoryItem[]>(`${API_BASE_URL}/inventory/low-stock${qs ? `?${qs}` : ''}`);
  },

  async getItem(id: string): Promise<InventoryItem> {
    return fetchJson<InventoryItem>(`${API_BASE_URL}/inventory/items/${id}`);
  },

  async createItem(data: {
    name: string;
    description?: string;
    partNumber?: string;
    quantity: number;
    minQty?: number | null;
    unit: string;
    projectId?: string | null;
    sourceType?: string;
    sourceId?: string;
  }): Promise<InventoryItem> {
    return fetchJson<InventoryItem>(`${API_BASE_URL}/inventory/items`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateItem(
    id: string,
    data: Partial<{
      name: string;
      description?: string;
      partNumber?: string;
      quantity: number;
      minQty?: number | null;
      unit: string;
      projectId?: string | null;
      sourceType?: string;
      sourceId?: string;
    }>
  ): Promise<InventoryItem> {
    return fetchJson<InventoryItem>(`${API_BASE_URL}/inventory/items/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteItem(id: string): Promise<void> {
    await fetchJson(`${API_BASE_URL}/inventory/items/${id}`, {
      method: 'DELETE',
    });
  },

  async getItemMovements(id: string): Promise<StockMovement[]> {
    return fetchJson<StockMovement[]>(`${API_BASE_URL}/inventory/items/${id}/movements`);
  },

  async adjustItemStock(
    id: string,
    data: { qty: number; reason: string; type?: 'IN' | 'OUT' | 'ADJUST' }
  ): Promise<{ movement: StockMovement; item: InventoryItem }> {
    return fetchJson<{ movement: StockMovement; item: InventoryItem }>(
      `${API_BASE_URL}/inventory/items/${id}/adjust`,
      {
        method: 'POST',
        body: JSON.stringify(data),
      }
    );
  },

  async syncPOItems(projectId: string | null, items: POSyncItemInput[]): Promise<InventoryItem[]> {
    return fetchJson<InventoryItem[]>(`${API_BASE_URL}/inventory/sync/po`, {
      method: 'POST',
      body: JSON.stringify({ projectId, items }),
    });
  },
};
