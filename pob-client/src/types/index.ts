export type POStatus =
  | 'Draft'
  | 'Pending'
  | 'Approved'
  | 'Sent'
  | 'Partially Received'
  | 'Received'
  | 'Completed'
  | 'Cancelled';

export type RepeatFrequency = 'None' | 'Daily' | 'Weekly' | 'Monthly';

export interface POItem {
  id: string;
  productId?: string | null;
  srNo: number;
  description: string;
  qty: number;
  unit: string;
  rate: number;
  discountPercent?: number;
  taxPercent?: number;
  hsnCode?: string;
  cgstAmount?: number | null;
  sgstAmount?: number | null;
  igstAmount?: number | null;
  taxAmount?: number | null;
  total: number;
  receivedQty?: number;
  remainingQty?: number;
}

export interface GoodsReceiptLine {
  id: string;
  grnId: string;
  poItemId: string;
  inventoryItemId: string;
  qtyReceived: number;
  createdAt: string;
}

export interface GoodsReceipt {
  id: string;
  grnNumber: string;
  poId: string;
  receivedDate: string;
  notes?: string | null;
  receivedById: string;
  receivedBy: string;
  createdAt: string;
  lines: GoodsReceiptLine[];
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
  projectId?: string;
  projectCode?: string;
  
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

  vendorStateCode?: string;

  // Financial Calculations
  subtotal: number;
  taxRate: number; // uniform per-line GST rate, or effective rate when lines differ
  taxAmount: number;
  cgstAmount?: number | null;
  sgstAmount?: number | null;
  igstAmount?: number | null;
  taxType?: 'INTRA' | 'INTER';
  gstSplitStored?: boolean;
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
  goodsReceipts?: GoodsReceipt[];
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
  paymentTerms?: string;
  purchaseOrders?: Array<{ id: string; poNumber: string; status: string; grandTotal: number; poDate: string }>;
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
  hsnCode?: string;
  unit: string;
  standardRate: number;
  taxPercent: number;
  category: string;
  stockQty?: number;
  sku?: string;
  isActive?: boolean;
}

export interface Reminder {
  id: string;
  poId?: string;
  poNumber?: string;
  title: string;
  description: string;
  reminderDate: string; // YYYY-MM-DD
  repeat: RepeatFrequency;
  status: 'Pending' | 'Completed' | 'Overdue';
  is_read?: boolean;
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
  stateCode: string;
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
  defaultPaymentTerms?: string;
  defaultDeliveryTerms?: string;
  hasLogo?: boolean;
  logoUrl?: string | null;
  updatedAt?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankIfscCode?: string;
  emailConfigured?: boolean;
}
