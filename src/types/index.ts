export type POStatus = 'Draft' | 'Pending' | 'Approved' | 'Sent' | 'Completed' | 'Cancelled';

export type PriorityLevel = 'High' | 'Medium' | 'Low';
export type NotificationType = 'Email' | 'In-App' | 'System';
export type RepeatFrequency = 'None' | 'Daily' | 'Weekly' | 'Monthly';

export interface POItem {
  id: string;
  srNo: number;
  description: string;
  qty: number;
  unit: string;
  rate: number;
  discountPercent?: number;
  taxPercent?: number;
  total: number;
}

export interface PaymentMilestone {
  id: string;
  percentage: number;
  condition: string;
  dueDate: string;
}

export interface POAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  uploadedAt: string;
  url?: string;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string; // e.g. MIPL/PO/2025-26/MINIROV/002
  poDate: string;
  dateOfSupply: string;
  reverseCharge: 'Y' | 'N';
  state: string;
  stateCode: string;
  panNo: string;
  fax?: string;
  phone?: string;
  email?: string;
  currency: string;
  
  // Vendor Info
  vendorId: string;
  vendorName: string;
  contactPerson: string;
  vendorPhone: string;
  vendorEmail: string;
  vendorAddress: string;
  vendorGstNo: string;
  vendorState: string;

  // Addresses
  deliveryAddress: string;
  billingAddress: string;

  // Products Table
  items: POItem[];

  // Financial Calculations
  subtotal: number;
  taxRate: number; // e.g., 18 for 18% ICGST
  taxAmount: number;
  roundOff: number;
  grandTotal: number;
  amountInWords: string;

  // Terms
  paymentTermsMilestones: PaymentMilestone[];
  termsAndConditions: string[];
  notes?: string;

  // Meta & Lifecycle
  status: POStatus;
  createdAt: string;
  updatedAt: string;
  createdBy: string;

  // Attachments
  attachments: POAttachment[];
}

export interface Vendor {
  id: string;
  name: string;
  code: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  gstin: string;
  pan: string;
  state: string;
  stateCode: string;
  category: string;
  status: 'Active' | 'Inactive';
  totalOrders: number;
  totalSpent: number;
  rating?: number;
  notes?: string;
}

export interface Product {
  id: string;
  code: string;
  name: string;
  description: string;
  unit: string;
  standardRate: number;
  taxPercent: number;
  category: string;
  stockQty?: number;
  sku?: string;
}

export interface Reminder {
  id: string;
  poId?: string;
  poNumber?: string;
  title: string;
  description: string;
  reminderDate: string; // YYYY-MM-DD
  reminderTime: string; // HH:MM
  priority: PriorityLevel;
  notificationType: NotificationType;
  repeat: RepeatFrequency;
  status: 'Pending' | 'Completed' | 'Overdue';
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  poId: string;
  poNumber: string;
  timestamp: string;
  action: 'Created' | 'Edited' | 'Approved' | 'Sent' | 'Reminder Created' | 'Reminder Completed' | 'Attachment Uploaded' | 'Status Changed';
  actor: string;
  details: string;
}

export interface CompanySettings {
  companyName: string;
  tagline: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  fax: string;
  email: string;
  website: string;
  cinNo: string;
  gstin: string;
  panNo: string;
  isoCertText: string;
  managingDirectorName: string;
  jurisdictionCity: string;
  defaultTerms: string[];
  logoUrl?: string;
}
