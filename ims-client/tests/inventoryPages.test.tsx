import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ItemsPage } from '../src/pages/ItemsPage';
import { ItemDetailModal } from '../src/components/modals/ItemDetailModal';
import { POSyncPage } from '../src/pages/POSyncPage';
import type { InventoryItem, StockMovement } from '../src/types/inventory';

const mockNavigate = vi.fn();
const mockRefreshItems = vi.fn();
const mockShowToast = vi.fn();
const mockCanEditProject = vi.fn();
const mockDeleteItem = vi.fn();
const mockGetItemMovements = vi.fn();
const mockAdjustItemStock = vi.fn();
const mockSyncPOToInventory = vi.fn();

const sampleItems: InventoryItem[] = [
  {
    id: 'inv-1',
    name: 'Servo Drive 400W',
    description: 'AC servo drive',
    partNumber: 'SD-400',
    quantity: 4,
    minQty: 10,
    unit: 'Pcs',
    projectId: 'proj-1',
    project: { id: 'proj-1', name: 'MiniROV', code: 'MINIROV' },
    sourceType: 'PO',
    sourceId: 'po-item-1',
    createdBy: 'Admin',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'inv-2',
    name: 'Hex Bolt M6',
    description: 'Stainless fastener',
    partNumber: 'HB-M6',
    quantity: 50,
    minQty: 20,
    unit: 'Nos',
    projectId: null,
    project: null,
    sourceType: 'MANUAL',
    sourceId: null,
    createdBy: 'Editor',
    createdAt: '2026-12-02T00:00:00Z',
    updatedAt: '2026-12-02T00:00:00Z',
  },
];

const sampleMovements: StockMovement[] = [
  {
    id: 'mv-1',
    type: 'IN',
    qty: 6,
    reason: 'Goods Receipt GRN-2026-001 (MIPL/PO/2026-27/MINIROV/001)',
    userId: 'u-1',
    inventoryItemId: 'inv-1',
    poId: 'po-1',
    poItemId: 'po-item-1',
    grnId: 'grn-1',
    createdAt: '2026-12-05T10:00:00Z',
    user: { id: 'u-1', name: 'Store Admin', email: 'store@mipl.test' },
  },
  {
    id: 'mv-2',
    type: 'ADJUST',
    qty: -2,
    reason: 'Damaged in inspection',
    userId: 'u-1',
    inventoryItemId: 'inv-1',
    createdAt: '2026-12-06T12:30:00Z',
    user: { id: 'u-1', name: 'Store Admin', email: 'store@mipl.test' },
  },
];

const invStateRef = {
  current: {
    items: sampleItems,
    projects: [{ id: 'proj-1', name: 'MiniROV', code: 'MINIROV', description: '' }],
    selectedProjectId: null as string | null,
    isLoadingItems: false,
    itemsError: null as string | null,
    canEditProject: (...args: any[]) => mockCanEditProject(...args),
    showToast: mockShowToast,
    refreshItems: mockRefreshItems,
    refreshProjects: vi.fn(),
  },
};

const authRef = {
  current: {
    user: { id: 'u-1', name: 'Admin', email: 'admin@mipl.test', isAdmin: true, hasPoAccess: true, hasImsAccess: true },
  },
};

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../src/context/InventoryContext', () => ({
  useInventory: () => invStateRef.current,
}));

vi.mock('../src/context/AuthContext', () => ({
  useAuth: () => authRef.current,
}));

vi.mock('../src/services/inventoryApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/services/inventoryApi')>();
  return {
    ...actual,
    inventoryApi: {
      ...actual.inventoryApi,
      deleteItem: (...args: any[]) => mockDeleteItem(...args),
      getItemMovements: (...args: any[]) => mockGetItemMovements(...args),
      adjustItemStock: (...args: any[]) => mockAdjustItemStock(...args),
      syncPOToInventory: (...args: any[]) => mockSyncPOToInventory(...args),
    },
  };
});

describe('ims-client ItemsPage list, low-stock badge, filters, and permissions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invStateRef.current.items = sampleItems;
    invStateRef.current.isLoadingItems = false;
    invStateRef.current.itemsError = null;
    mockCanEditProject.mockReturnValue(true);
    mockGetItemMovements.mockResolvedValue(sampleMovements);
  });

  it('renders inventory items with project/General badges and PO/Manual sources', () => {
    render(
      <MemoryRouter>
        <ItemsPage onOpenAddItem={vi.fn()} onOpenEditItem={vi.fn()} onOpenPOSync={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.getByText('Servo Drive 400W')).toBeInTheDocument();
    expect(screen.getByText('Hex Bolt M6')).toBeInTheDocument();
    expect(screen.getByText('MINIROV')).toBeInTheDocument();
    expect(screen.getByText('General')).toBeInTheDocument();
    expect(screen.getByText('Manual')).toBeInTheDocument();
    expect(screen.getByText('po-item-1')).toBeInTheDocument();
  });

  it('displays Low Stock warning badge only on items at or below minQty and filters when toggled', () => {
    render(
      <MemoryRouter>
        <ItemsPage onOpenAddItem={vi.fn()} onOpenEditItem={vi.fn()} onOpenPOSync={vi.fn()} />
      </MemoryRouter>
    );

    // Only Servo Drive (qty 4 <= minQty 10) shows low badge, not Hex Bolt (qty 50 > minQty 20)
    expect(screen.getByText('Low (Min 10)')).toBeInTheDocument();
    expect(screen.queryByText('Low (Min 20)')).not.toBeInTheDocument();

    // Toggle Low Stock filter button
    fireEvent.click(screen.getByRole('button', { name: /Low Stock/i }));
    expect(screen.getByText('Servo Drive 400W')).toBeInTheDocument();
    expect(screen.queryByText('Hex Bolt M6')).not.toBeInTheDocument();
  });

  it('filters by search query and resets empty filters', () => {
    render(
      <MemoryRouter>
        <ItemsPage onOpenAddItem={vi.fn()} onOpenEditItem={vi.fn()} onOpenPOSync={vi.fn()} />
      </MemoryRouter>
    );

    const searchInput = screen.getByLabelText('Search inventory items');
    fireEvent.change(searchInput, { target: { value: 'HB-M6' } });
    expect(screen.queryByText('Servo Drive 400W')).not.toBeInTheDocument();
    expect(screen.getByText('Hex Bolt M6')).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'UnknownSKU' } });
    expect(screen.getByText('No matching inventory items')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(screen.getByText('Servo Drive 400W')).toBeInTheDocument();
  });

  it('shows Read-only labels for viewers and allows delete with confirmation for editors', async () => {
    mockCanEditProject.mockReturnValue(false);
    const { rerender } = render(
      <MemoryRouter>
        <ItemsPage onOpenAddItem={vi.fn()} onOpenEditItem={vi.fn()} onOpenPOSync={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.getAllByText('Read-only')).toHaveLength(2);
    expect(screen.queryByTitle('Delete item')).not.toBeInTheDocument();

    mockCanEditProject.mockReturnValue(true);
    mockDeleteItem.mockResolvedValueOnce(undefined);
    rerender(
      <MemoryRouter>
        <ItemsPage onOpenAddItem={vi.fn()} onOpenEditItem={vi.fn()} onOpenPOSync={vi.fn()} />
      </MemoryRouter>
    );

    fireEvent.click(screen.getAllByTitle('Delete item')[0]);
    expect(await screen.findByText('Delete Inventory Item?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Item' }));
    await waitFor(() => expect(mockDeleteItem).toHaveBeenCalledWith('inv-1'));
  });

  it('renders LoadingState and ErrorState retry on ItemsPage', () => {
    invStateRef.current.itemsError = 'Failed to fetch stock';
    const { rerender } = render(
      <MemoryRouter>
        <ItemsPage onOpenAddItem={vi.fn()} onOpenEditItem={vi.fn()} onOpenPOSync={vi.fn()} />
      </MemoryRouter>
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to fetch stock');
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(mockRefreshItems).toHaveBeenCalledTimes(1);

    invStateRef.current.itemsError = null;
    invStateRef.current.isLoadingItems = true;
    rerender(
      <MemoryRouter>
        <ItemsPage onOpenAddItem={vi.fn()} onOpenEditItem={vi.fn()} onOpenPOSync={vi.fn()} />
      </MemoryRouter>
    );
    expect(screen.getByRole('status')).toHaveTextContent('Loading inventory items...');
  });
});

describe('ims-client ItemDetailModal movement ledger & manual ADJUST', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invStateRef.current.items = sampleItems;
    mockCanEditProject.mockReturnValue(true);
    mockGetItemMovements.mockResolvedValue(sampleMovements);
  });

  it('loads and renders goods-receipt (GRN Linked) and ADJUST movements in ledger', async () => {
    render(<ItemDetailModal item={sampleItems[0]} isOpen={true} onClose={vi.fn()} />);

    expect(await screen.findByText(/Stock Movement History \(2\)/)).toBeInTheDocument();
    expect(screen.getByText(/Goods Receipt GRN-2026-001/)).toBeInTheDocument();
    expect(screen.getByText('GRN Linked')).toBeInTheDocument();
    expect(screen.getByText('+6')).toBeInTheDocument();
    expect(screen.getByText('-2')).toBeInTheDocument();
  });

  it('shows movement error or empty state cleanly when API returns error or []', async () => {
    mockGetItemMovements.mockRejectedValueOnce(new Error('Ledger unavailable'));
    const { rerender } = render(<ItemDetailModal item={sampleItems[0]} isOpen={true} onClose={vi.fn()} />);
    expect(await screen.findByText('Ledger unavailable')).toBeInTheDocument();

    mockGetItemMovements.mockResolvedValueOnce([]);
    rerender(<ItemDetailModal item={sampleItems[1]} isOpen={true} onClose={vi.fn()} />);
    expect(await screen.findByText(/No stock movements recorded yet/i)).toBeInTheDocument();
  });

  it('validates ADJUST delta/reason/negative stock and submits valid adjustment', async () => {
    mockAdjustItemStock.mockResolvedValueOnce({ item: { ...sampleItems[0], quantity: 7 } });
    mockRefreshItems.mockResolvedValueOnce(undefined);

    render(<ItemDetailModal item={sampleItems[0]} isOpen={true} onClose={vi.fn()} />);
    await screen.findByText(/Stock Movement History/);

    const qtyInput = screen.getByPlaceholderText('e.g. +5 or -2');
    const reasonInput = screen.getByPlaceholderText(/Cycle count correction/i);
    const form = qtyInput.closest('form')!;

    // Zero / empty delta
    fireEvent.submit(form);
    expect((await screen.findAllByText(/Enter a non-zero quantity change/i)).length).toBeGreaterThan(0);

    // Missing reason
    fireEvent.change(qtyInput, { target: { value: '3' } });
    fireEvent.submit(form);
    expect((await screen.findAllByText(/A reason is required for stock adjustments/i)).length).toBeGreaterThan(0);

    // Negative resulting stock (4 + -10 = -6)
    fireEvent.change(qtyInput, { target: { value: '-10' } });
    fireEvent.change(reasonInput, { target: { value: 'Test over-deduct' } });
    fireEvent.submit(form);
    expect((await screen.findAllByText(/cannot go negative/i)).length).toBeGreaterThan(0);
    expect(mockAdjustItemStock).not.toHaveBeenCalled();

    // Valid adjustment (+3)
    fireEvent.change(qtyInput, { target: { value: '3' } });
    fireEvent.change(reasonInput, { target: { value: 'Restocked spare units' } });
    fireEvent.submit(form);

    await waitFor(() => {
      expect(mockAdjustItemStock).toHaveBeenCalledWith('inv-1', {
        qty: 3,
        reason: 'Restocked spare units',
      });
    });
  });

  it('hides manual ADJUST form for read-only viewers', async () => {
    mockCanEditProject.mockReturnValue(false);
    render(<ItemDetailModal item={sampleItems[0]} isOpen={true} onClose={vi.fn()} />);
    await screen.findByText(/Stock Movement History/);
    expect(screen.getByText(/Read-only access: Editor or Team Leader role/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apply Adjustment' })).not.toBeInTheDocument();
  });
});

describe('ims-client POSyncPage deprecated boundary view', () => {
  it('displays Deprecated notice pointing to GRN in PO Builder', () => {
    render(
      <MemoryRouter>
        <POSyncPage />
      </MemoryRouter>
    );
    expect(screen.getByText('Deprecated')).toBeInTheDocument();
    expect(screen.getByText(/prefer recording Goods Received \(GRN\) directly on finalised POs/i)).toBeInTheDocument();
  });
});
