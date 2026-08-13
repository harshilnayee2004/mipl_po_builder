import React from 'react';
import {
  FolderKanban,
  Package,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  LogOut,
  ShieldCheck,
  UserCheck,
  Users,
  Crown,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useInventory } from '../../context/InventoryContext';
import { useLocation, useNavigate } from 'react-router-dom';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onRequestLogout: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  onRequestLogout,
}) => {
  const { user } = useAuth();
  const { projects, items } = useInventory();
  const navigate = useNavigate();
  const location = useLocation();

  const userMemberships = user?.memberships || user?.projectMemberships || [];
  const isCanManageUsers = !!user?.isAdmin || userMemberships.some((m) => m.role === 'TL');
  const isTLOnly = !user?.isAdmin && userMemberships.some((m) => m.role === 'TL');

  const getPathForTab = (tabId: string) => {
    switch (tabId) {
      case 'projects': return '/projects';
      case 'general': return '/inventory/general';
      case 'items': return '/inventory';
      case 'po-sync': return '/po-sync';
      case 'users': return '/users';
      default: return '/projects';
    }
  };

  const isTabActive = (tabId: string) => {
    const path = location.pathname;
    if (tabId === 'projects') return path.startsWith('/projects') && !path.includes('/items');
    if (tabId === 'general') return path === '/inventory/general';
    if (tabId === 'items') return path === '/inventory' || (path.startsWith('/projects/') && path.endsWith('/items'));
    if (tabId === 'po-sync') return path === '/po-sync';
    if (tabId === 'users') return path === '/users';
    return false;
  };

  const navItems = [
    {
      id: 'projects',
      label: 'Assigned Projects',
      icon: FolderKanban,
      badge: projects.length > 0 ? projects.length : undefined,
    },
    {
      id: 'items',
      label: 'Inventory',
      icon: Package,
      badge: items.length > 0 ? items.length : undefined,
    },
    {
      id: 'po-sync',
      label: 'PO Synchronization',
      icon: RefreshCw,
    },
    ...(isCanManageUsers
      ? [
          {
            id: 'users',
            label: 'User Management',
            icon: Users,
          },
        ]
      : []),
  ];


  return (
    <aside
      className={`h-screen bg-white text-slate-700 flex flex-col transition-all duration-300 ease-in-out z-30 flex-shrink-0 border-r border-slate-200/80 relative no-print shadow-2xs ${
        collapsed ? 'w-16' : 'w-64'
      }`}
    >
      {/* Brand Header */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200/80">
        {!collapsed && (
          <div className="flex items-center gap-2.5 overflow-hidden cursor-pointer" onClick={() => navigate('/projects')}>
            <img
              src="/mipl.png"
              alt="ProcureFlow Logo"
              className="w-8 h-8 rounded-lg object-contain bg-white p-0.5 shadow-2xs flex-shrink-0 border border-slate-100"
            />
            <div className="flex flex-col">
              <span className="font-bold text-slate-900 tracking-tight text-xs leading-none flex items-center gap-1">
                ProcureFlow Inventory
              </span>
              <span className="text-[10px] text-slate-500 truncate max-w-[140px] mt-0.5 font-medium">
                Maharshi Industries
              </span>
            </div>
          </div>
        )}

        {collapsed && (
          <img
            src="/mipl.png"
            alt="ProcureFlow Logo"
            className="w-8 h-8 rounded-lg object-contain bg-white p-0.5 mx-auto shadow-2xs border border-slate-100 cursor-pointer"
            onClick={() => navigate('/projects')}
          />
        )}
      </div>

      {/* Navigation Items */}
      <div className="flex-1 py-4 px-3 space-y-1.5 overflow-y-auto flex flex-col items-center">
        {!collapsed && (
          <div className="w-full px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Inventory System
          </div>
        )}

        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = isTabActive(item.id);

          return (
            <button
              key={item.id}
              onClick={() => navigate(getPathForTab(item.id))}
              className={`w-full flex items-center rounded-lg text-sm font-medium transition-colors relative group ${
                collapsed ? 'justify-center p-2.5' : 'gap-3 px-3 py-2.5'
              } ${
                isActive
                  ? 'bg-blue-50 text-blue-700 font-semibold border border-blue-100'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
              title={collapsed ? item.label : undefined}
            >
              <Icon
                className={`w-5 h-5 flex-shrink-0 ${
                  isActive ? 'text-blue-600' : 'text-slate-400 group-hover:text-slate-600'
                }`}
              />
              {!collapsed && (
                <span className="flex-1 text-left flex items-center justify-between">
                  {item.label}
                  {item.badge !== undefined && (
                    <span
                      className={`text-[10px] font-bold font-mono ml-2 px-1.5 py-0.5 rounded-full ${
                        isActive ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* User Session Footer */}
      <div className="p-3 border-t border-slate-200/80 space-y-2">
        {!collapsed && user && (
          <div className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200/60">
            <div className="flex flex-col truncate pr-2">
              <span className="text-xs font-bold text-slate-900 truncate flex items-center gap-1">
                {user.name}
                {user.isAdmin && <span title="System Admin"><ShieldCheck className="w-3 h-3 text-amber-600" /></span>}
                {isTLOnly && <span title="Team Leader"><Crown className="w-3 h-3 text-purple-600" /></span>}
              </span>
              <span className="text-[10px] text-slate-500 truncate flex items-center gap-0.5 mt-0.5 font-medium">
                {user.isAdmin ? (
                  <span className="text-amber-700 font-semibold">System Administrator</span>
                ) : isTLOnly ? (
                  <span className="text-purple-700 font-semibold flex items-center gap-0.5">
                    <Crown className="w-2.5 h-2.5" /> Team Leader
                  </span>
                ) : (
                  <span className="text-emerald-700 flex items-center gap-0.5">
                    <UserCheck className="w-2.5 h-2.5" /> IMS Authorized
                  </span>
                )}
              </span>

            </div>
            <button
              onClick={onRequestLogout}
              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}

        {collapsed && (
          <button
            onClick={onRequestLogout}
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
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors mx-auto cursor-pointer"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </aside>
  );
};
