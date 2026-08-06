import React from 'react';
import { 
  PlusCircle, 
  Bell, 
  ChevronLeft, 
  ChevronRight, 
  Building2,
  Plus
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { clsx } from 'clsx';

interface SidebarProps {
  activeTab: string;
  onNavigate: (tab: string) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onNewPO?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onNavigate,
  collapsed,
  onToggleCollapse,
  onNewPO
}) => {
  const { companySettings, reminders } = useApp();

  const overdueCount = reminders.filter(r => r.status === 'Overdue' || (r.status === 'Pending' && r.reminderDate < new Date().toISOString().split('T')[0])).length;

  const navItems = [
    { id: 'create-po', label: 'PO Builder', icon: PlusCircle, isPrimary: true },
    { id: 'new-po', label: 'New PO', icon: Plus, onClick: onNewPO },
    { id: 'reminders', label: 'Set Reminders', icon: Bell, badge: overdueCount > 0 ? overdueCount : undefined },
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
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold shadow-2xs flex-shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="flex flex-col">
              <span className="font-bold text-slate-900 tracking-tight text-xs leading-none flex items-center gap-1">
                ProcureFlow
                <span className="text-[9px] bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded border border-blue-200/60 font-mono font-bold">PDF</span>
              </span>
              <span className="text-[10px] text-slate-500 truncate max-w-[140px] mt-0.5 font-medium">
                {companySettings.companyName || 'Maharshi Industries'}
              </span>
            </div>
          </div>
        )}

        {collapsed && (
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold mx-auto shadow-2xs text-xs">
            PF
          </div>
        )}
      </div>

      {/* Navigation List */}
      <div className="flex-1 py-4 px-2 space-y-1.5 overflow-y-auto">
        <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
          {!collapsed ? 'Core Features' : ''}
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          if (item.isPrimary) {
            return (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id)}
                className={clsx(
                  "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-all my-1 group",
                  isActive
                    ? "bg-slate-900 text-white shadow-2xs"
                    : "text-slate-700 hover:bg-slate-100/70"
                )}
                title={collapsed ? item.label : undefined}
              >
                <Icon className={clsx("w-4 h-4 flex-shrink-0", isActive ? "text-white" : "text-slate-500")} />
                {!collapsed && (
                  <span className="flex-1 text-left flex items-center justify-between">
                    {item.label}
                  </span>
                )}
              </button>
            );
          }

          return (
            <button
              key={item.id}
              onClick={() => {
                if (item.onClick) {
                  item.onClick();
                } else {
                  onNavigate(item.id);
                }
              }}
              className={clsx(
                "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors relative group",
                isActive
                  ? "bg-slate-100 text-slate-900 font-semibold"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
              )}
              title={collapsed ? item.label : undefined}
            >
              <Icon className={clsx("w-4 h-4 flex-shrink-0", isActive ? "text-slate-900" : "text-slate-400 group-hover:text-slate-600")} />
              {!collapsed && (
                <span className="flex-1 text-left flex items-center justify-between">
                  {item.label}
                  {item.badge !== undefined && (
                    <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-blue-100 text-blue-700 font-mono">
                      {item.badge}
                    </span>
                  )}
                </span>
              )}
              {collapsed && item.badge !== undefined && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-blue-600" />
              )}
            </button>
          );
        })}
      </div>

      {/* Footer Collapse Toggle */}
      <div className="p-3 border-t border-slate-200/80 flex items-center justify-between">
        {!collapsed && (
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <kbd className="px-1.5 py-0.5 bg-slate-100 rounded border border-slate-200 text-[10px] font-mono text-slate-500">
              Ctrl+K
            </kbd>
            <span>Search</span>
          </div>
        )}
        <button
          onClick={onToggleCollapse}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors mx-auto"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>
    </aside>
  );
};
