export type ProjectRole = 'TL' | 'EDITOR' | 'VIEWER';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  isAdmin: boolean;
  hasPoAccess: boolean;
  hasImsAccess: boolean;
  mustChangePassword?: boolean;
  projectMemberships?: Array<{
    projectId: string;
    role: ProjectRole;
  }>;
  memberships?: Array<{
    projectId: string;
    role: ProjectRole;
    project: {
      id: string;
      name: string;
      code: string;
    };
  }>;
}

export interface User {
  id: string;
  name: string;
  email: string;
  isAdmin: boolean;
  hasPoAccess: boolean;
  hasImsAccess: boolean;
  mustChangePassword?: boolean;
  createdAt: string;
  updatedAt?: string;
  memberships?: Array<{
    projectId: string;
    role: ProjectRole;
    project: {
      id: string;
      name: string;
      code: string;
    };
  }>;
}

export interface ProjectMember {
  id: string;
  projectId: string;
  userId: string;
  role: ProjectRole;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    name: string;
    email: string;
  };
}

export interface Project {
  id: string;
  name: string;
  code: string;
  description?: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
  members?: ProjectMember[];
  items?: InventoryItem[];
  _count?: {
    items: number;
  };
}

export type ItemSourceType = 'MANUAL' | 'PO';

export interface InventoryItem {
  id: string;
  name: string;
  description?: string;
  partNumber?: string;
  quantity: number;
  minQty?: number | null;
  unit: string;
  projectId?: string | null;
  sourceType: ItemSourceType;
  sourceId?: string | null;
  createdBy: string;
  updatedBy?: string | null;
  createdAt: string;
  updatedAt: string;
  project?: {
    id: string;
    name: string;
    code: string;
  } | null;
}

export type StockMovementType = 'IN' | 'OUT' | 'ADJUST';

export interface StockMovement {
  id: string;
  type: StockMovementType;
  qty: number;
  reason: string;
  userId: string;
  inventoryItemId: string;
  poId?: string | null;
  poItemId?: string | null;
  grnId?: string | null;
  createdAt: string;
  user?: {
    id: string;
    name: string;
    email: string;
  };
}

export interface POSyncItemInput {
  description: string;
  partNumber?: string;
  qty: number;
  unit: string;
  poId: string;
  poNumber?: string;
  poLineItemId?: string;
}
