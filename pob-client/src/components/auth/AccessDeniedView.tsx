import React from 'react';
import { ShieldX, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const AccessDeniedView: React.FC = () => {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 font-sans">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-sm">
        <div className="w-16 h-16 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto mb-4">
          <ShieldX className="w-8 h-8" />
        </div>

        <h2 className="text-xl font-bold text-slate-900 mb-2">No PO Access</h2>

        <p className="text-xs text-slate-600 mb-6 leading-relaxed">
          Hello <span className="text-slate-900 font-semibold">{user?.name || user?.email}</span>. You currently do not have permission to access the{' '}
          <span className="text-blue-600 font-semibold">Purchase Order Builder</span>.
        </p>

        <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700 mb-6 text-left space-y-1.5 font-medium">
          <p className="font-bold text-slate-900">What does this mean?</p>
          <p className="text-slate-600">• Module access for PO Builder is controlled separately from Inventory Management.</p>
          <p className="text-slate-600">
            • Contact your system administrator to grant your account{' '}
            <code className="bg-white px-1 py-0.5 rounded text-blue-600 font-mono text-[11px] border border-slate-200">
              hasPoAccess
            </code>{' '}
            permission.
          </p>
        </div>

        <button
          onClick={logout}
          className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl transition-colors inline-flex items-center justify-center gap-2"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
};
