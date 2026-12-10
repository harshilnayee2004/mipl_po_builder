import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CreatePOPage } from '../src/pages/CreatePOPage';
import { POListPage } from '../src/pages/POListPage';
import { SettingsPage } from '../src/pages/SettingsPage';
import type { PurchaseOrder, Vendor, Product, CompanySettings } from '../src/types';

const mockCreatePurchaseOrder = vi.fn();
const mockUpdatePurchaseOrder = vi.fn();
const mockDeletePurchaseOrder = vi.fn();
const mockUpdatePOStatus = vi.fn();
const mockUpdateSettings = vi.fn();
const mockRefreshData = vi.fn();
const mockShowToast = vi.fn();
const mockReceiveGoods = vi.fn();
const mockUploadLogo = vi.fn();
const mockDeleteLogo = vi.fn();

const mockVendors: Vendor[] = [
  {
    id: 'v-1',
    name: 'Alpha Drives Pvt Ltd',
    code: 'VEND-01',
    contactPerson: 'Rajesh Patel',
    email: 'rajesh@alpha.test',
    phone: '9876543210',
    address: 'Plot 5, MIDC Pune',
    gstin: '27AABCU9603R1ZM',
    pan: 'AABCU9603R',
    state: 'Maharashtra',
    stateCode: '27',
    category: 'Motors',
    status: 'Active',
    totalOrders: 2,
    totalSpent: 50000,
    rating: 4.5,
  },
  {
    id: 'v-2',
    name: 'Gujarat Bearings Co',
    code: 'VEND-02',
    contactPerson: 'Meera Shah',
    email: 'meera@guj.test',
    phone: '9988776655',
    address: 'GIDC Vatva, Ahmedabad',
    gstin: '24AAACR8890P1Z1',
    pan: 'AAACR8890P',
    state: 'Gujarat',
    stateCode: '24',
    category: 'Bearings',
    status: 'Active',
    totalOrders: 1,
    totalSpent: 12000,
    rating: 4.8,
  },
];

const mockProducts: Product[] = [
  {
    id: 'p-1',
    code: 'PRD-101',
    name: 'Nema23 Stepper Motor',
    description: 'High torque stepper motor 2.8Nm',
    hsnCode: '85015210',
    unit: 'Pcs',
    standardRate: 1500,
    taxPercent: 18,
    category: 'Motors',
    stockQty: 0,
    isActive: true,
  },
];

const mockSettings: CompanySettings = {
  companyName: 'Maharshi Industries Pvt. Ltd.',
  tagline: 'Solutions for a Smarter World',
  addressLine1: '506, Aarya Epoch',
  addressLine2: 'Navrangpura',
  city: 'Ahmedabad',
  state: 'Gujarat',
  stateCode: '24',
  pincode: '380009',
  phone: '079-27470712',
  fax: '079-27470714',
  email: 'info@mipl.test',
  website: 'www.mipl.test',
  cinNo: 'U31501GJ2014PTC078341',
  gstin: '24AAJCM0488L1Z4',
  panNo: 'AAJCM0488L',
  isoCertText: 'ISO 9001',
  managingDirectorName: 'MD',
  jurisdictionCity: 'Ahmedabad',
  defaultTerms: ['Deliver within 25 days'],
  defaultPaymentTerms: '50% Advance\n50% Before dispatch',
  defaultDeliveryTerms: 'Deliver at Ahmedabad plant.',
  hasLogo: false,
  logoUrl: null,
  bankName: 'HDFC Bank',
  bankAccountNumber: '5020001234',
  bankIfscCode: 'HDFC0000123',
  emailConfigured: true,
};

const mockPOs: PurchaseOrder[] = [
  {
    id: 'po-1',
    poNumber: 'MIPL/PO/2026-27/GEN/001',
    poDate: '2026-12-01',
    dateOfSupply: '2026-12-15',
    reverseCharge: 'N',
    state: 'Gujarat',
    stateCode: '24',
    vendorId: 'v-1',
    vendorName: 'Alpha Drives Pvt Ltd',
    vendorGstNo: '27AABCU9603R1ZM',
    vendorState: 'Maharashtra',
    vendorAddress: 'Pune',
    deliveryAddress: 'Ahmedabad',
    billingAddress: 'Ahmedabad',
    subtotal: 3000,
    taxRate: 18,
    taxAmount: 540,
    cgstAmount: 0,
    sgstAmount: 0,
    igstAmount: 540,
    roundOff: 0,
    grandTotal: 3540,
    amountInWords: 'Three Thousand Five Hundred Forty Only',
    paymentTermsMilestones: [],
    termsAndConditions: [],
    status: 'Approved',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    createdBy: 'Admin User',
    items: [
      {
        id: 'item-1',
        srNo: 1,
        description: 'Nema23 Stepper Motor',
        qty: 2,
        unit: 'Pcs',
        rate: 1500,
        taxPercent: 18,
        total: 3000,
        receivedQty: 0,
        remainingQty: 2,
      },
    ],
  },
  {
    id: 'po-2',
    poNumber: 'TMP/PO/002',
    poDate: '2026-12-05',
    dateOfSupply: '2026-12-25',
    reverseCharge: 'N',
    state: 'Gujarat',
    stateCode: '24',
    vendorId: 'v-2',
    vendorName: 'Gujarat Bearings Co',
    vendorGstNo: '24AAACR8890P1Z1',
    vendorState: 'Gujarat',
    vendorAddress: 'Ahmedabad',
    deliveryAddress: 'Ahmedabad',
    billingAddress: 'Ahmedabad',
    subtotal: 2000,
    taxRate: 18,
    taxAmount: 360,
    cgstAmount: 180,
    sgstAmount: 180,
    igstAmount: 0,
    roundOff: 0,
    grandTotal: 2360,
    amountInWords: 'Two Thousand Three Hundred Sixty Only',
    paymentTermsMilestones: [],
    termsAndConditions: [],
    status: 'Draft',
    createdAt: '2026-12-05T00:00:00Z',
    updatedAt: '2026-12-05T00:00:00Z',
    createdBy: 'Buyer User',
    items: [
      {
        id: 'item-2',
        srNo: 1,
        description: 'Linear Ball Bearing 20mm',
        qty: 4,
        unit: 'Nos',
        rate: 500,
        taxPercent: 18,
        total: 2000,
      },
    ],
  },
];

const appStateRef = {
  current: {
    vendors: mockVendors,
    products: mockProducts,
    purchaseOrders: mockPOs,
    companySettings: mockSettings,
    projectOptions: [{ id: 'proj-1', name: 'MiniROV', code: 'MINIROV' }],
    activityLogs: [],
    reminders: [],
    isLoading: false,
    error: null as string | null,
    createPurchaseOrder: mockCreatePurchaseOrder,
    updatePurchaseOrder: mockUpdatePurchaseOrder,
    deletePurchaseOrder: mockDeletePurchaseOrder,
    updatePOStatus: mockUpdatePOStatus,
    updateSettings: mockUpdateSettings,
    refreshData: mockRefreshData,
    showToast: mockShowToast,
    receiveGoods: mockReceiveGoods,
  },
};

const authStateRef = {
  current: {
    user: { id: 'u-admin', name: 'Admin', email: 'admin@mipl.test', isAdmin: true, hasPoAccess: true, hasImsAccess: true } as any,
  },
};

vi.mock('../src/context/AppContext', () => ({
  useApp: () => appStateRef.current,
}));

vi.mock('../src/context/AuthContext', () => ({
  useAuth: () => authStateRef.current,
}));

vi.mock('../src/utils/pdfExport', () => ({
  exportPOToPDF: vi.fn().mockResolvedValue(undefined),
  printPODocument: vi.fn(),
}));

vi.mock('../src/services/apiService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/services/apiService')>();
  return {
    ...actual,
    settingsApi: {
      ...actual.settingsApi,
      uploadLogo: (...args: any[]) => mockUploadLogo(...args),
      deleteLogo: (...args: any[]) => mockDeleteLogo(...args),
    },
  };
});

describe('pob-client CreatePOPage validation, selection, finalise, and confirm dialogs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    appStateRef.current.error = null;
    appStateRef.current.isLoading = false;
    appStateRef.current.purchaseOrders = mockPOs;
    appStateRef.current.companySettings = mockSettings;
  });

  it('requires vendor name before saving Draft or Finalising', async () => {
    render(<CreatePOPage onNavigate={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save Draft' }));

    expect(await screen.findAllByText(/Vendor \/ Party Name is required before saving/i)).not.toHaveLength(0);
    expect(mockCreatePurchaseOrder).not.toHaveBeenCalled();
  });

  it('blocks Save & Finalise when vendor state & GSTIN are missing, while permitting Save Draft once item is filled', async () => {
    mockCreatePurchaseOrder.mockResolvedValueOnce({
      ...mockPOs[1],
      id: 'po-new-draft',
      poNumber: 'TMP/PO/099',
      status: 'Draft',
    });

    render(<CreatePOPage onNavigate={vi.fn()} />);

    fireEvent.change(screen.getByPlaceholderText('Vendor Name'), { target: { value: 'Manual Supplier' } });
    fireEvent.change(screen.getByLabelText('Item 1 description'), { target: { value: 'Test Bolt M8' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save & Finalise' }));
    expect(await screen.findAllByText(/Vendor state is required to finalise/i)).not.toHaveLength(0);
    expect(mockCreatePurchaseOrder).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Save Draft' }));
    await waitFor(() => {
      expect(mockCreatePurchaseOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          vendorName: 'Manual Supplier',
          status: 'Draft',
        })
      );
    });
  });

  it('requires at least one line item with non-empty description before saving', async () => {
    render(<CreatePOPage onNavigate={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText('Vendor Name'), { target: { value: 'Manual Supplier' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Draft' }));

    expect(await screen.findAllByText(/enter a description for at least one line item/i)).not.toHaveLength(0);
    expect(mockCreatePurchaseOrder).not.toHaveBeenCalled();
  });

  it('auto-fills vendor fields and catalog product rate/unit/tax, then saves & finalises PO', async () => {
    mockCreatePurchaseOrder.mockResolvedValueOnce({
      ...mockPOs[0],
      id: 'po-final-1',
      poNumber: 'MIPL/PO/2026-27/GEN/010',
      status: 'Approved',
    });

    const onSavedPO = vi.fn();
    render(<CreatePOPage onNavigate={vi.fn()} onSavedPO={onSavedPO} />);

    // Select active vendor
    fireEvent.change(screen.getByLabelText('Select Active Vendor (Auto-fill)'), { target: { value: 'v-1' } });
    expect((screen.getByPlaceholderText('Vendor Name') as HTMLInputElement).value).toBe('Alpha Drives Pvt Ltd');

    // Select catalog product
    fireEvent.change(screen.getByLabelText('Pick catalog product for item 1'), { target: { value: 'p-1' } });
    expect((screen.getByLabelText('Item 1 description') as HTMLTextAreaElement).value).toContain('Nema23 Stepper Motor');
    expect((screen.getByLabelText(/Rate/i) as HTMLInputElement).value).toBe('1500');

    fireEvent.change(screen.getByLabelText(/Qty/i), { target: { value: '3' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save & Finalise' }));
    await waitFor(() => {
      expect(mockCreatePurchaseOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          vendorId: 'v-1',
          vendorName: 'Alpha Drives Pvt Ltd',
          status: 'Approved',
          subtotal: 4500,
        })
      );
    });
    expect(onSavedPO).toHaveBeenCalledTimes(1);
  });

  it('maps server GSTIN/vendor error on save to inline field error', async () => {
    mockCreatePurchaseOrder.mockRejectedValueOnce(new Error('Invalid vendor GSTIN format'));
    render(<CreatePOPage onNavigate={vi.fn()} />);

    fireEvent.change(screen.getByPlaceholderText('Vendor Name'), { target: { value: 'Bad GST Vendor' } });
    fireEvent.change(screen.getByLabelText('Item 1 description'), { target: { value: 'Controller' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Draft' }));

    expect(await screen.findAllByText(/Invalid vendor GSTIN format/i)).not.toHaveLength(0);
  });

  it('opens dirty Reset ConfirmDialog and discards unsaved edits when confirmed', async () => {
    render(<CreatePOPage onNavigate={vi.fn()} />);

    fireEvent.change(screen.getByPlaceholderText('Vendor Name'), { target: { value: 'Dirty Vendor' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));

    expect(await screen.findByText('Reset Purchase Order?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Discard Changes' }));

    await waitFor(() => {
      expect((screen.getByPlaceholderText('Vendor Name') as HTMLInputElement).value).toBe('');
    });
    expect(mockShowToast).toHaveBeenCalledWith('Started new blank Purchase Order', 'info');
  });

  it('keeps item lines editable for Draft/Approved POs without goods receipts', () => {
    render(<CreatePOPage onNavigate={vi.fn()} editingPoId="po-1" />);
    expect(screen.getByLabelText('Item 1 description')).not.toBeDisabled();
    expect(screen.getByLabelText('Pick catalog product for item 1')).not.toBeDisabled();
  });

  it('locks item lines and shows lock notice when editing a PO with existing goods receipts', () => {
    appStateRef.current.purchaseOrders = [
      { ...mockPOs[0], id: 'po-locked', status: 'Partially Received' },
    ];
    render(<CreatePOPage onNavigate={vi.fn()} editingPoId="po-locked" />);
    expect(screen.getByText(/Goods have been received against this Purchase Order/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Pick catalog product for item 1')).toBeDisabled();
  });

  it('adds and removes line items on a blank PO', () => {
    render(<CreatePOPage onNavigate={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add Row' }));
    expect(screen.getByLabelText('Item 2 description')).toBeInTheDocument();
    const removeButtons = screen.getAllByRole('button').filter((btn) =>
      btn.querySelector('svg.lucide-trash-2')
    );
    fireEvent.click(removeButtons[1]);
    expect(screen.queryByLabelText('Item 2 description')).not.toBeInTheDocument();
  });

  it('triggers Cancel Editing ConfirmDialog when editing existing PO with unsaved changes', async () => {
    const onClearEditPO = vi.fn();
    render(<CreatePOPage onNavigate={vi.fn()} editingPoId="po-1" onClearEditPO={onClearEditPO} />);

    fireEvent.change(screen.getByPlaceholderText('Vendor Name'), { target: { value: 'Modified Vendor' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel Editing' }));

    expect(await screen.findByText('Cancel Editing?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Discard Changes' }));
    expect(onClearEditPO).toHaveBeenCalledTimes(1);
  });
});

describe('pob-client POListPage filters, delete confirm dialog, and states', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    appStateRef.current.error = null;
    appStateRef.current.isLoading = false;
    appStateRef.current.purchaseOrders = mockPOs;
  });

  it('filters purchase orders by search query, status pill, and resets empty filters', async () => {
    render(
      <POListPage
        onNavigate={vi.fn()}
        onEditPO={vi.fn()}
        onViewPODocument={vi.fn()}
        onAddReminderForPO={vi.fn()}
      />
    );

    expect(screen.getByText('MIPL/PO/2026-27/GEN/001')).toBeInTheDocument();
    expect(screen.getByText('TMP/PO/002')).toBeInTheDocument();

    // Filter by status pill Draft
    fireEvent.click(screen.getByRole('button', { name: /Draft/i }));
    expect(screen.queryByText('MIPL/PO/2026-27/GEN/001')).not.toBeInTheDocument();
    expect(screen.getByText('TMP/PO/002')).toBeInTheDocument();

    // Reset back to All Orders and filter by search
    fireEvent.click(screen.getByRole('button', { name: /All Orders/i }));
    const searchInput = screen.getByLabelText('Search purchase orders');
    fireEvent.change(searchInput, { target: { value: 'Alpha' } });
    expect(screen.getByText('MIPL/PO/2026-27/GEN/001')).toBeInTheDocument();
    expect(screen.queryByText('TMP/PO/002')).not.toBeInTheDocument();

    // Unmatched search shows empty state & Reset Filters clears it
    fireEvent.change(searchInput, { target: { value: 'NonExistentXYZ' } });
    expect(screen.getAllByText('No Purchase Orders match').length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: 'Reset Filters' })[0]);
    expect(screen.getAllByText('TMP/PO/002').length).toBeGreaterThan(0);
  });

  it('filters purchase orders by vendor selection and line-item description search', async () => {
    const user = userEvent.setup();
    render(
      <POListPage
        onNavigate={vi.fn()}
        onEditPO={vi.fn()}
        onViewPODocument={vi.fn()}
        onAddReminderForPO={vi.fn()}
      />
    );

    const searchInput = screen.getByLabelText('Search purchase orders');
    fireEvent.change(searchInput, { target: { value: 'Linear Ball Bearing' } });
    expect(screen.getAllByText('TMP/PO/002').length).toBeGreaterThan(0);
    expect(screen.queryByText('MIPL/PO/2026-27/GEN/001')).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: '' } });
    const vendorCombo = screen.getByRole('combobox');
    await user.click(vendorCombo);
    await user.click(await screen.findByRole('option', { name: 'Alpha Drives Pvt Ltd' }));
    expect(screen.getAllByText('MIPL/PO/2026-27/GEN/001').length).toBeGreaterThan(0);
    await waitFor(() => {
      expect(screen.queryByText('TMP/PO/002')).not.toBeInTheDocument();
    });
  });

  it('confirms deletion via Delete Purchase Order AlertDialog and supports Cancel', async () => {
    render(
      <POListPage
        onNavigate={vi.fn()}
        onEditPO={vi.fn()}
        onViewPODocument={vi.fn()}
        onAddReminderForPO={vi.fn()}
      />
    );

    const deleteButtons = screen.getAllByTitle('Delete PO');
    fireEvent.click(deleteButtons[0]);

    expect(await screen.findByText('Delete Purchase Order?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mockDeletePurchaseOrder).not.toHaveBeenCalled();

    fireEvent.click(deleteButtons[0]);
    expect(await screen.findByText('Delete Purchase Order?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Order' }));
    expect(mockDeletePurchaseOrder).toHaveBeenCalledWith('po-1');
  });

  it('opens ReceiveGoodsModal from PO History row action on Approved PO', async () => {
    render(
      <POListPage
        onNavigate={vi.fn()}
        onEditPO={vi.fn()}
        onViewPODocument={vi.fn()}
        onAddReminderForPO={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Receive goods' }));
    expect(await screen.findByText(/Receive Goods — MIPL\/PO\/2026-27\/GEN\/001/i)).toBeInTheDocument();
  });

  it('renders LoadingState and ErrorState with Retry button on POListPage', () => {
    appStateRef.current.error = 'Backend unreachable';
    const { rerender } = render(
      <POListPage
        onNavigate={vi.fn()}
        onEditPO={vi.fn()}
        onViewPODocument={vi.fn()}
        onAddReminderForPO={vi.fn()}
      />
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Backend unreachable');
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(mockRefreshData).toHaveBeenCalledTimes(1);

    appStateRef.current.error = null;
    appStateRef.current.isLoading = true;
    appStateRef.current.purchaseOrders = [];
    rerender(
      <POListPage
        onNavigate={vi.fn()}
        onEditPO={vi.fn()}
        onViewPODocument={vi.fn()}
        onAddReminderForPO={vi.fn()}
      />
    );
    expect(screen.getByRole('status')).toHaveTextContent('Loading purchase orders...');
  });
});

describe('pob-client SettingsPage access, terms, validation, and logo upload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    appStateRef.current.companySettings = mockSettings;
    authStateRef.current.user = { id: 'u-admin', name: 'Admin', email: 'admin@mipl.test', isAdmin: true };
  });

  it('denies access to non-admin users', () => {
    authStateRef.current.user = { id: 'u-po', name: 'PO User', email: 'po@mipl.test', isAdmin: false };
    render(<SettingsPage />);
    expect(screen.getByText('Access denied')).toBeInTheDocument();
    expect(screen.getByText(/administrators only/i)).toBeInTheDocument();
  });

  it('validates required company name and saves separate payment and delivery terms', async () => {
    mockUpdateSettings.mockResolvedValueOnce(mockSettings);
    render(<SettingsPage />);

    const companyInput = screen.getByDisplayValue('Maharshi Industries Pvt. Ltd.');
    fireEvent.change(companyInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Settings' }));
    expect(await screen.findByText('Company name is required.')).toBeInTheDocument();
    expect(mockUpdateSettings).not.toHaveBeenCalled();

    fireEvent.change(companyInput, { target: { value: 'MIPL Updated Ltd' } });
    fireEvent.change(screen.getByLabelText(/Default Payment Terms/i), { target: { value: '100% Net 30' } });
    fireEvent.change(screen.getByLabelText(/Default Delivery Terms/i), { target: { value: 'At Factory Gate' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Settings' }));

    await waitFor(() => {
      expect(mockUpdateSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          companyName: 'MIPL Updated Ltd',
          defaultPaymentTerms: '100% Net 30',
          defaultDeliveryTerms: 'At Factory Gate',
        })
      );
    });
  });

  it('validates logo file type/size and supports PNG upload + Remove logo', async () => {
    mockUploadLogo.mockResolvedValueOnce({ ...mockSettings, hasLogo: true, logoUrl: '/api/settings/logo' });
    mockDeleteLogo.mockResolvedValueOnce({ ...mockSettings, hasLogo: false, logoUrl: null });

    const { container } = render(<SettingsPage />);
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;

    // Invalid file type
    const svgFile = new File(['<svg></svg>'], 'bad.svg', { type: 'image/svg+xml' });
    fireEvent.change(fileInput, { target: { files: [svgFile] } });
    expect(mockShowToast).toHaveBeenCalledWith('Logo must be a PNG or JPG image.', 'warning');
    expect(mockUploadLogo).not.toHaveBeenCalled();

    // Valid PNG upload
    const pngFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'logo.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });
    await waitFor(() => expect(mockUploadLogo).toHaveBeenCalledWith(pngFile));

    // Delete logo button appears when hasLogo is true
    const removeBtn = await screen.findByRole('button', { name: 'Remove logo' });
    fireEvent.click(removeBtn);
    await waitFor(() => expect(mockDeleteLogo).toHaveBeenCalledTimes(1));
  });

  it('renders server save error alert and bank/email configuration status on SettingsPage', async () => {
    mockUpdateSettings.mockRejectedValueOnce(new Error('GSTIN state mismatch'));
    render(<SettingsPage />);

    expect(screen.getByText('configured')).toBeInTheDocument();
    expect((screen.getByDisplayValue('HDFC Bank') as HTMLInputElement).value).toBe('HDFC Bank');

    fireEvent.click(screen.getByRole('button', { name: 'Save Settings' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('GSTIN state mismatch');
  });
});
