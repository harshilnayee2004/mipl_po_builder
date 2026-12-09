import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { LoadingState, ErrorState, EmptyState, ConfirmDialog } from '../src/components/ui/state-panel';
import { ReceiveGoodsModal } from '../src/components/po/ReceiveGoodsModal';
import { Sidebar } from '../src/components/layout/Sidebar';
import type { PurchaseOrder } from '../src/types';

const mockReceiveGoods = vi.fn();
const mockAuthUser = { current: { id: 'u1', name: 'Test User', email: 'u@test.com', isAdmin: false, hasPoAccess: true, hasImsAccess: false } as any };

vi.mock('../src/context/AppContext', () => ({
  useApp: () => ({
    receiveGoods: mockReceiveGoods,
    companySettings: { companyName: 'MIPL' },
    reminders: [],
    purchaseOrders: [],
  }),
}));

vi.mock('../src/context/AuthContext', () => ({
  useAuth: () => ({
    user: mockAuthUser.current,
  }),
}));

const samplePo: PurchaseOrder = {
  id: 'po-1',
  poNumber: 'MIPL/PO/2026-27/GEN/001',
  poDate: '2026-12-09',
  dateOfSupply: '2026-12-20',
  reverseCharge: 'N',
  state: 'Gujarat',
  stateCode: '24',
  vendorId: 'v-1',
  vendorName: 'Test Vendor Pvt Ltd',
  vendorAddress: 'Ahmedabad',
  vendorGstNo: '24AAAAA0000A1Z5',
  deliveryAddress: 'Ahmedabad',
  billingAddress: 'Ahmedabad',
  subtotal: 10000,
  taxRate: 18,
  taxAmount: 1800,
  cgstAmount: 900,
  sgstAmount: 900,
  igstAmount: 0,
  roundOff: 0,
  grandTotal: 11800,
  amountInWords: 'Eleven Thousand Eight Hundred Only',
  paymentTermsMilestones: [],
  termsAndConditions: [],
  status: 'Partially Received',
  createdAt: '2026-12-09T00:00:00Z',
  updatedAt: '2026-12-09T00:00:00Z',
  createdBy: 'Admin',
  items: [
    {
      id: 'item-1',
      srNo: 1,
      description: 'Stepper Motor Nema23',
      qty: 10,
      unit: 'Pcs',
      rate: 1000,
      taxPercent: 18,
      total: 10000,
      receivedQty: 4,
      remainingQty: 6,
    },
    {
      id: 'item-2',
      srNo: 2,
      description: 'Mounting Bracket',
      qty: 5,
      unit: 'Pcs',
      rate: 200,
      taxPercent: 18,
      total: 1000,
      receivedQty: 5,
      remainingQty: 0,
    },
  ],
};

describe('pob-client StatePanel & ConfirmDialog components', () => {
  it('renders LoadingState, ErrorState retry action, EmptyState action, and ConfirmDialog callbacks', () => {
    const onRetry = vi.fn();
    const onAction = vi.fn();
    const onConfirm = vi.fn();
    const onClose = vi.fn();

    const { rerender } = render(<LoadingState message="Fetching POs..." />);
    expect(screen.getByRole('status')).toHaveTextContent('Fetching POs...');

    rerender(<ErrorState message="Network timeout" onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Network timeout');
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(<EmptyState title="No POs yet" actionLabel="Create PO" onAction={onAction} />);
    expect(screen.getByText('No POs yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create PO' }));
    expect(onAction).toHaveBeenCalledTimes(1);

    rerender(
      <ConfirmDialog
        isOpen={true}
        onClose={onClose}
        onConfirm={onConfirm}
        title="Delete draft?"
        description="Cannot be undone"
        confirmLabel="Confirm Delete"
      />
    );
    expect(screen.getByText('Delete draft?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Delete' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe('pob-client ReceiveGoodsModal qty validation and submission', () => {
  beforeEach(() => {
    mockReceiveGoods.mockReset();
  });

  it('enforces remaining qty limits, disables completed lines, and submits valid receipts', async () => {
    const onClose = vi.fn();
    mockReceiveGoods.mockResolvedValueOnce(undefined);

    render(<ReceiveGoodsModal po={samplePo} isOpen={true} onClose={onClose} />);

    // Completed item checkbox & input should be disabled
    const doneCheckbox = screen.getByLabelText('Select line item Mounting Bracket') as HTMLInputElement;
    expect(doneCheckbox).toBeDisabled();
    expect(screen.getByText('Done')).toBeInTheDocument();

    // Remaining item is pre-selected with remaining qty = 6
    const qtyInput = screen.getByLabelText('Receive quantity for Stepper Motor Nema23') as HTMLInputElement;
    expect(qtyInput.value).toBe('6');

    // Entering over remaining qty (10 > 6) shows error and prevents API call
    fireEvent.change(qtyInput, { target: { value: '10' } });
    fireEvent.submit(qtyInput.closest('form')!);
    expect(await screen.findByText(/exceeds remaining qty \(6\)/i)).toBeInTheDocument();
    expect(mockReceiveGoods).not.toHaveBeenCalled();

    // Valid partial qty (4 <= 6) calls receiveGoods and closes
    fireEvent.change(qtyInput, { target: { value: '4' } });
    fireEvent.submit(qtyInput.closest('form')!);

    await waitFor(() => {
      expect(mockReceiveGoods).toHaveBeenCalledWith('po-1', expect.objectContaining({
        lines: [{ poItemId: 'item-1', qtyReceived: 4 }],
      }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('pob-client role-based Sidebar', () => {
  it('hides admin links (Audit Log, Settings) for non-admin and shows them for admin', () => {
    const onNavigate = vi.fn();
    mockAuthUser.current = { id: 'u1', name: 'PO User', email: 'po@test.com', isAdmin: false, hasPoAccess: true, hasImsAccess: false };

    const { rerender } = render(
      <Sidebar activeTab="dashboard" onNavigate={onNavigate} collapsed={false} onToggleCollapse={vi.fn()} />
    );

    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(screen.getByText('Vendors')).toBeInTheDocument();
    expect(screen.queryByText('Audit Log')).not.toBeInTheDocument();
    expect(screen.queryByText('Settings')).not.toBeInTheDocument();

    mockAuthUser.current = { id: 'a1', name: 'Admin', email: 'admin@test.com', isAdmin: true, hasPoAccess: true, hasImsAccess: true };
    rerender(
      <Sidebar activeTab="dashboard" onNavigate={onNavigate} collapsed={false} onToggleCollapse={vi.fn()} />
    );

    expect(screen.getByText('Audit Log')).toBeInTheDocument();
    expect(screen.getByText('Settings')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Settings'));
    expect(onNavigate).toHaveBeenCalledWith('settings');
  });
});

describe('pob-client 401 session-expired logout handler', () => {
  it('triggers single POST /auth/logout and redirects once on concurrent 401s (skips /auth/*)', async () => {
    vi.resetModules();

    const originalLocation = window.location;
    let hrefValue = 'http://localhost:5173/dashboard';
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        get href() {
          return hrefValue;
        },
        set href(v: string) {
          hrefValue = v;
        },
      },
    });

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/logout')) {
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ success: false, error: 'Unauthorized' }), { status: 401 });
    });
    vi.stubGlobal('fetch', fetchMock);

    try {
      const { purchaseOrderApi, vendorApi } = await import('../src/services/apiService');
      await Promise.allSettled([purchaseOrderApi.list(), vendorApi.list()]);

      await waitFor(() => {
        const logoutCalls = fetchMock.mock.calls.filter((c) => String(c[0]).endsWith('/auth/logout'));
        expect(logoutCalls).toHaveLength(1);
        expect(hrefValue).toBe('/');
      });
    } finally {
      vi.unstubAllGlobals();
      Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
    }
  });
});
