import React from 'react';
import {
  PlusCircle,
  History,
  Bell,
  ChevronLeft,
  ChevronRight,
  Plus,
  LogOut
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { clsx } from 'clsx';

interface SidebarProps {
  activeTab: string;
  onNavigate: (tab: string) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onNewPO?: () => void;
  onRequestLogout?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onNavigate,
  collapsed,
  onToggleCollapse,
  onNewPO,
  onRequestLogout
}) => {
  const { companySettings, reminders, purchaseOrders } = useApp();
  const { user, logout } = useAuth();

  const handleLogout = () => {
    if (onRequestLogout) {
      onRequestLogout();
    } else {
      logout();
    }
  };

  const overdueCount = reminders.filter(r => r.status === 'Overdue' || (r.status === 'Pending' && r.reminderDate < new Date().toISOString().split('T')[0])).length;

  const navItems = [
    { id: 'create-po', label: 'PO Builder', icon: PlusCircle, isPrimary: true },
    { id: 'po-history', label: 'PO History', icon: History, badge: purchaseOrders.length > 0 ? purchaseOrders.length : undefined },
    { id: 'reminders', label: 'Reminders', icon: Bell, badge: overdueCount > 0 ? overdueCount : undefined },
  ];

  return (
    <aside
      className={clsx(
        "h-screen bg-white text-slate-700 flex flex-col transition-all duration-300 ease-in-out z-30 flex-shrink-0 border-r border-slate-200/80 relative no-print shadow-2xs",
        collapsed ? "w-16" : "w-64"
      )}
    >
      {/* Brand Header */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200/80">
        {!collapsed && (
          <div className="flex items-center gap-2.5 overflow-hidden">
            <img src="/mipl.png" alt="PO Builder Logo" className="w-8 h-8 rounded-lg object-contain bg-white p-0.5 shadow-2xs flex-shrink-0 border border-slate-100" />
            <div className="flex flex-col">
              <span className="font-bold text-slate-900 tracking-tight text-xs leading-none flex items-center gap-1">
                PO Builder
              </span>
              <span className="text-[10px] text-slate-500 truncate max-w-[140px] mt-0.5 font-medium">
                {companySettings.companyName || 'Maharshi Industries'}
              </span>
            </div>
          </div>
        )}

        {collapsed && (
          <img src="/mipl.png" alt="PO Builder Logo" className="w-8 h-8 rounded-lg object-contain bg-white p-0.5 mx-auto shadow-2xs border border-slate-100" />
        )}
      </div>

      {/* Navigation List */}
      <div className="flex-1 py-4 px-3 space-y-1.5 overflow-y-auto flex flex-col items-center">
        {!collapsed && (
          <div className="w-full px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Core Features
          </div>
        )}
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          if (item.isPrimary) {
            return (
              <div key={item.id} className="w-full my-1 relative group">
                <button
                  onClick={() => onNavigate(item.id)}
                  className={clsx(
                    "w-full flex items-center rounded-lg text-sm font-medium transition-all",
                    collapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2.5 pr-9",
                    isActive
                      ? "bg-slate-900 text-white shadow-md"
                      : "text-slate-700 hover:bg-slate-100"
                  )}
                  title={collapsed ? item.label : undefined}
                >
                  <Icon className={clsx("w-5 h-5 flex-shrink-0", isActive ? "text-white" : "text-slate-500 group-hover:text-slate-900")} />
                  {!collapsed && (
                    <span className="flex-1 text-left">
                      {item.label}
                    </span>
                  )}
                </button>

                {!collapsed && onNewPO && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onNewPO();
                    }}
                    className={clsx(
                      "absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md transition-colors",
                      isActive
                        ? "text-slate-300 hover:text-white hover:bg-slate-800"
                        : "text-slate-400 hover:text-slate-900 hover:bg-slate-200"
                    )}
                    title="Create New Blank PO"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          }

          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={clsx(
                "w-full flex items-center rounded-lg text-sm font-medium transition-colors relative group",
                collapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2.5",
                isActive
                  ? "bg-slate-100 text-slate-900 font-semibold"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
              )}
              title={collapsed ? item.label : undefined}
            >
              <Icon className={clsx("w-5 h-5 flex-shrink-0", isActive ? "text-slate-900" : "text-slate-400 group-hover:text-slate-600")} />
              {!collapsed && (
                <span className="flex-1 text-left flex items-center justify-between">
                  {item.label}
                  {item.badge !== undefined && (
                    <span className={clsx("text-[10px] font-bold font-mono ml-2", isActive ? "text-slate-950" : "text-slate-400 group-hover:text-slate-600")}>
                      {item.badge}
                    </span>
                  )}
                </span>
              )}
              {collapsed && item.badge !== undefined && (
                <span className="absolute top-1 right-1 w-2.5 h-2.5 border-2 border-white rounded-full bg-blue-600" />
              )}
            </button>
          );
        })}
      </div>

      {/* User Session Footer */}
      <div className="p-3 border-t border-slate-200/80 space-y-2">
        {!collapsed && user && (
          <div className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-100">
            <div className="flex flex-col truncate pr-2">
              <span className="text-xs font-bold text-slate-900 truncate">{user.name}</span>
              <span className="text-[10px] text-slate-500 truncate">{user.email}</span>
            </div>
            <button
              onClick={handleLogout}
              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}

        {collapsed && (
          <button
            onClick={handleLogout}
            className="w-full flex justify-center p-2.5 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
            title="Sign Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}

        {/* Collapse Toggle Button */}
        <div className="flex items-center justify-between pt-1">
          <button
            onClick={onToggleCollapse}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors mx-auto"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </aside>
  );
};

