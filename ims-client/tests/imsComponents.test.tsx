import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  formatCurrency,
  formatIndianNumber,
  formatDate,
  formatDateTime,
} from '../src/utils/formatters';
import { LoadingState, ErrorState, EmptyState } from '../src/components/ui/state-panel';
import { Sidebar } from '../src/components/layout/Sidebar';

const mockUserRef = {
  current: {
    id: 'u1',
    name: 'Inventory Viewer',
    email: 'viewer@test.com',
    isAdmin: false,
    hasPoAccess: false,
    hasImsAccess: true,
    memberships: [{ projectId: 'p1', role: 'VIEWER' }],
  } as any,
};

vi.mock('../src/context/AuthContext', () => ({
  useAuth: () => ({
    user: mockUserRef.current,
  }),
}));

vi.mock('../src/context/InventoryContext', () => ({
  useInventory: () => ({
    projects: [{ id: 'p1', name: 'Project A', code: 'PRJA' }],
    items: [{ id: 'i1', name: 'Sensor', quantity: 5 }],
  }),
}));

describe('ims-client formatters', () => {
  it('formats ₹ currency, Indian grouping, and DD-MM-YYYY dates', () => {
    expect(formatCurrency(123456)).toBe('₹1,23,456.00');
    expect(formatCurrency(Number.NaN)).toBe('₹0.00');
    expect(formatIndianNumber(100000)).toBe('1,00,000');
    expect(formatDate('2026-12-09')).toBe('09-12-2026');
    expect(formatDate('')).toBe('-');
    expect(formatDateTime('')).toBe('-');
  });
});

describe('ims-client state panels', () => {
  it('renders LoadingState, ErrorState with retry button, and EmptyState with action', () => {
    const onRetry = vi.fn();
    const onAction = vi.fn();

    const { rerender } = render(<LoadingState message="Loading stock..." />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading stock...');

    rerender(<ErrorState message="Server offline" onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Server offline');
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(<EmptyState title="No items" actionLabel="Add Item" onAction={onAction} />);
    expect(screen.getByText('No items')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add Item' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

describe('ims-client role-based Sidebar', () => {
  it('hides User Management for VIEWER/EDITOR and shows it for TL or Admin', () => {
    mockUserRef.current = {
      id: 'u1',
      name: 'Viewer',
      email: 'v@test.com',
      isAdmin: false,
      hasPoAccess: false,
      hasImsAccess: true,
      memberships: [{ projectId: 'p1', role: 'VIEWER' }],
    };

    const { rerender } = render(
      <MemoryRouter initialEntries={['/inventory']}>
        <Sidebar collapsed={false} onToggleCollapse={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.getByText('Projects')).toBeInTheDocument();
    expect(screen.getByText('Inventory')).toBeInTheDocument();
    expect(screen.getByText('PO Synchronization')).toBeInTheDocument();
    expect(screen.getByText('Deprecated')).toBeInTheDocument();
    expect(screen.queryByText('User Management')).not.toBeInTheDocument();

    mockUserRef.current = {
      id: 'u2',
      name: 'TL User',
      email: 'tl@test.com',
      isAdmin: false,
      hasPoAccess: false,
      hasImsAccess: true,
      memberships: [{ projectId: 'p1', role: 'TL' }],
    };
    rerender(
      <MemoryRouter initialEntries={['/users']}>
        <Sidebar collapsed={false} onToggleCollapse={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.getByText('User Management')).toBeInTheDocument();
  });
});

describe('ims-client 401 session-expired logout handler', () => {
  it('logs out once and redirects to / when authenticated API requests return 401', async () => {
    vi.resetModules();

    const originalLocation = window.location;
    let hrefValue = 'http://localhost:5174/inventory';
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
      const { inventoryApi } = await import('../src/services/inventoryApi');
      await Promise.allSettled([inventoryApi.getUsers(), inventoryApi.getUsers()]);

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
