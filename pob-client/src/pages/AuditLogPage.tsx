import React, { useCallback, useEffect, useState } from 'react';
import { ScrollText, ChevronLeft, ChevronRight, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { auditLogApi, type AuditLogEntry } from '../services/apiService';
import { formatDateTime } from '../utils/formatters';
import { LoadingState, EmptyState, ErrorState } from '../components/ui';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const KNOWN_ACTIONS = [
  'LOGIN_SUCCESS',
  'LOGIN_FAILURE',
  'USER_CREATED',
  'USER_UPDATED',
  'USER_PERMISSIONS_CHANGED',
  'PASSWORD_CHANGED',
  'PROJECT_MEMBER_ROLE_CHANGED',
  'PROJECT_MEMBER_REMOVED',
  'PO_CREATED',
  'PO_FINALISED',
  'PO_UPDATED',
  'PO_STATUS_CHANGED',
  'PO_DELETED',
  'GOODS_RECEIVED',
  'STOCK_ADJUSTED',
  'SETTINGS_UPDATED',
];

interface UserOption {
  id: string;
  name: string;
  email: string;
}

export const AuditLogPage: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = !!user?.isAdmin;

  const [rows, setRows] = useState<AuditLogEntry[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [limit] = useState(25);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [userFilter, setUserFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [users, setUsers] = useState<UserOption[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const result = await auditLogApi.list({
        userId: userFilter || undefined,
        action: actionFilter || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        page,
        limit,
      });
      setRows(result.data);
      setTotal(result.pagination.total);
      setTotalPages(result.pagination.totalPages);
    } catch (err: any) {
      setError(err.message || 'Failed to load audit log');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, userFilter, actionFilter, dateFrom, dateTo, page, limit]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!isAdmin) return;
    fetch(`${API_BASE_URL}/users`, { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.success && Array.isArray(json.data)) setUsers(json.data);
      })
      .catch(() => undefined);
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <div className="bg-white border border-slate-200/80 rounded-xl p-8 text-center shadow-2xs">
        <ShieldAlert className="w-8 h-8 text-amber-500 mx-auto mb-3" />
        <h2 className="text-sm font-semibold text-slate-900">Access denied</h2>
        <p className="text-xs text-slate-500 mt-1">The audit log is available to administrators only.</p>
      </div>
    );
  }

  const resetPage = (fn: () => void) => () => {
    setPage(1);
    fn();
  };

  return (
    <div className="space-y-4 max-w-[1400px] mx-auto font-sans text-slate-900">
      <header className="flex items-center gap-2.5">
        <ScrollText className="w-5 h-5 text-slate-500" />
        <div>
          <h1 className="text-lg font-semibold text-slate-900 tracking-tight">Audit Log</h1>
          <p className="text-xs text-slate-500">Read-only record of security and operational events ({total} entries)</p>
        </div>
      </header>

      {/* Filters */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-2xs">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <label htmlFor="audit-user-filter" className="block text-[11px] font-medium text-slate-600 mb-1">User</label>
            <select
              id="audit-user-filter"
              value={userFilter}
              onChange={(e) => { setPage(1); setUserFilter(e.target.value); }}
              className="w-full h-8 text-xs bg-white border border-slate-200 rounded-md px-2 shadow-2xs"
            >
              <option value="">All users</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>{u.name} ({u.email})</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="audit-action-filter" className="block text-[11px] font-medium text-slate-600 mb-1">Action</label>
            <select
              id="audit-action-filter"
              value={actionFilter}
              onChange={(e) => { setPage(1); setActionFilter(e.target.value); }}
              className="w-full h-8 text-xs bg-white border border-slate-200 rounded-md px-2 shadow-2xs"
            >
              <option value="">All actions</option>
              {KNOWN_ACTIONS.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="audit-date-from" className="block text-[11px] font-medium text-slate-600 mb-1">From</label>
            <input
              id="audit-date-from"
              type="date"
              value={dateFrom}
              onChange={(e) => resetPage(() => setDateFrom(e.target.value))()}
              className="w-full h-8 text-xs bg-white border border-slate-200 rounded-md px-2 shadow-2xs"
            />
          </div>
          <div>
            <label htmlFor="audit-date-to" className="block text-[11px] font-medium text-slate-600 mb-1">To</label>
            <input
              id="audit-date-to"
              type="date"
              value={dateTo}
              onChange={(e) => resetPage(() => setDateTo(e.target.value))()}
              className="w-full h-8 text-xs bg-white border border-slate-200 rounded-md px-2 shadow-2xs"
            />
          </div>
        </div>
      </div>

      {error && (
        <ErrorState message={error} onRetry={load} />
      )}

      {/* Table */}
      <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">User</th>
                <th className="py-2.5 px-3">Action</th>
                <th className="py-2.5 px-3">Entity</th>
                <th className="py-2.5 px-3">Summary</th>
                <th className="py-2.5 px-3">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && (
                <tr>
                  <td colSpan={6}>
                    <LoadingState message="Loading audit log..." />
                  </td>
                </tr>
              )}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    {userFilter || actionFilter || dateFrom || dateTo ? (
                      <EmptyState
                        title="No audit entries match"
                        description="No audit entries match these filters."
                        actionLabel="Clear Filters"
                        onAction={() => {
                          setUserFilter('');
                          setActionFilter('');
                          setDateFrom('');
                          setDateTo('');
                          setPage(1);
                        }}
                      />
                    ) : (
                      <EmptyState
                        title="No audit entries yet"
                        description="Security and operational events will appear here."
                      />
                    )}
                  </td>
                </tr>
              )}
              {rows.map((row) => (
                <React.Fragment key={row.id}>
                  <tr
                    className="hover:bg-slate-50/60 cursor-pointer"
                    onClick={() => setExpandedId(expandedId === row.id ? null : row.id)}
                  >
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-500">
                      {formatDateTime(row.createdAt)}
                    </td>
                    <td className="py-2.5 px-3">
                      {row.user ? (
                        <span>
                          <span className="font-medium text-slate-800">{row.user.name}</span>{' '}
                          <span className="text-slate-400">{row.user.email}</span>
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-mono text-[11px] font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                        {row.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-500">
                      {row.entityType}
                      {row.entityId ? <span className="block font-mono text-[10px] text-slate-400">{row.entityId}</span> : null}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{row.summary || '—'}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-400">{row.ip || '—'}</td>
                  </tr>
                  {expandedId === row.id && (
                    <tr className="bg-slate-50/70">
                      <td colSpan={6} className="py-3 px-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <p className="text-[11px] font-semibold text-slate-500 mb-1">Before</p>
                            <pre className="text-[11px] bg-white border border-slate-200 rounded-md p-2 overflow-x-auto">
                              {row.before === null || row.before === undefined ? '—' : JSON.stringify(row.before, null, 2)}
                            </pre>
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold text-slate-500 mb-1">After</p>
                            <pre className="text-[11px] bg-white border border-slate-200 rounded-md p-2 overflow-x-auto">
                              {row.after === null || row.after === undefined ? '—' : JSON.stringify(row.after, null, 2)}
                            </pre>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-2.5 text-xs text-slate-500">
          <span>Page {page} of {totalPages} · {total} entries</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => p + 1)}
              className="flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
