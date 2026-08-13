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
  Search,
  Layers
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

  const isTabActive = (tabId: string) => {
    const path = location.pathname;
    if (tabId === 'projects') return path.startsWith('/projects') && !path.includes('/items');
    if (tabId === 'items') return path === '/inventory' || (path.startsWith('/projects/') && path.endsWith('/items'));
    if (tabId === 'po-sync') return path === '/po-sync';
    if (tabId === 'users') return path === '/users';
    return false;
  };

  const navItems = [
    {
      id: 'projects',
      label: 'Projects',
      icon: FolderKanban,
      path: '/projects',
      badge: projects.length > 0 ? projects.length : undefined,
    },
    {
      id: 'items',
      label: 'Inventory',
      icon: Package,
      path: '/inventory',
      badge: items.length > 0 ? items.length : undefined,
    },
    {
      id: 'po-sync',
      label: 'PO Synchronization',
      icon: RefreshCw,
      path: '/po-sync',
    },
    ...(isCanManageUsers
      ? [
        {
          id: 'users',
          label: 'User Management',
          icon: Users,
          path: '/users',
        },
      ]
      : []),
  ];

  const getUserInitials = () => {
    if (!user?.name) return 'U';
    return user.name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <aside
      className={`h-screen bg-sidebar text-sidebar-foreground flex flex-col transition-all duration-300 ease-in-out z-30 flex-shrink-0 border-r border-sidebar-border relative no-print ${collapsed ? 'w-16' : 'w-64'
        }`}
    >
      {/* Collapse Toggle Button - Overlapping Border */}
      <button
        onClick={onToggleCollapse}
        className="absolute top-6 -right-3 z-40 flex h-6 w-6 items-center justify-center rounded-full border border-sidebar-border bg-sidebar text-sidebar-foreground shadow-xs hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all duration-200 cursor-pointer"
        title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
      >
        {collapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />}
      </button>

      {/* Brand Header */}
      <div className="h-14 px-4 flex items-center border-b border-sidebar-border select-none">
        <div
          onClick={() => navigate('/projects')}
          className="flex items-center gap-2.5 overflow-hidden cursor-pointer w-full p-1.5 rounded-lg hover:bg-sidebar-accent/50 transition-colors"
        >
          <img
            src="/mipl.png"
            alt="MIPL Logo"
            className="w-8 h-8 rounded-lg object-contain bg-white p-0.5 shadow-xs flex-shrink-0 border border-sidebar-border"
          />
          {!collapsed && (
            <div className="flex flex-col truncate">
              <span className="font-semibold text-sidebar-foreground tracking-tight text-xs leading-none flex items-center gap-1">
                Inventory Management
              </span>
              <span className="text-[10px] text-muted-foreground truncate max-w-[140px] mt-0.5 font-medium">
                Maharshi Industries Pvt. Ltd.
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Navigation Content */}
      <div className="flex-1 py-4 px-3 space-y-4 overflow-y-auto flex flex-col">
        {/* Mock Search (Shadcn style Command bar) */}
        {!collapsed && (
          <div className="px-1 mb-2">
            <button
              onClick={() => navigate('/projects')}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border border-sidebar-border bg-sidebar/50 text-[11px] text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all cursor-pointer shadow-3xs"
            >
              <div className="flex items-center gap-2">
                <Search className="w-3.5 h-3.5" />
                <span>Search projects...</span>
              </div>
              <kbd className="pointer-events-none inline-flex h-4 select-none items-center gap-0.5 rounded border border-sidebar-border bg-muted px-1 font-mono text-[9px] font-medium text-muted-foreground opacity-100">
                <span className="text-[8px]">⌘</span>K
              </kbd>
            </button>
          </div>
        )}

        {/* Collapsed Search Icon placeholder */}
        {collapsed && (
          <div className="flex justify-center mb-2">
            <button
              onClick={() => navigate('/projects')}
              className="p-2 rounded-lg text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors cursor-pointer"
              title="Search projects"
            >
              <Search className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Flat navigation list */}
        <div className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = isTabActive(item.id);

            return (
              <button
                key={item.id}
                onClick={() => navigate(item.path)}
                className={`w-full flex items-center rounded-md text-xs font-medium transition-colors relative group cursor-pointer ${collapsed ? 'justify-center p-2.5' : 'gap-2.5 px-2.5 py-2'
                  } ${isActive
                    ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
                    : 'text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent/50'
                  }`}
                title={collapsed ? item.label : undefined}
              >
                <Icon
                  className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-sidebar-primary' : 'text-muted-foreground group-hover:text-sidebar-foreground'
                    }`}
                />
                {!collapsed && (
                  <span className="flex-1 text-left flex items-center justify-between">
                    {item.label}
                    {item.badge !== undefined && (
                      <span
                        className="text-[9px] font-medium font-mono ml-2 px-1.5 py-0.2 rounded-md bg-muted text-muted-foreground border border-sidebar-border/30"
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
      </div>

      {/* User Session Footer */}
      <div className="p-3 border-t border-sidebar-border flex flex-col gap-2">
        {user && (
          <div className={`flex items-center rounded-lg bg-sidebar-accent/40 border border-sidebar-border/50 transition-all ${collapsed ? 'justify-center p-1.5' : 'justify-between p-2'
            }`}>
            <div className="flex items-center gap-2 overflow-hidden">
              {/* Initials Avatar */}
              <div className="w-8 h-8 rounded-full bg-linear-to-br from-indigo-500 to-blue-600 text-white font-bold text-xs flex items-center justify-center flex-shrink-0 shadow-3xs select-none">
                {getUserInitials()}
              </div>

              {!collapsed && (
                <div className="flex flex-col truncate">
                  <span className="text-[11px] font-semibold text-sidebar-foreground truncate flex items-center gap-1 select-none">
                    {user.name}
                  </span>
                  <span className="text-[9px] text-muted-foreground truncate select-none">
                    {user.isAdmin ? (
                      <span className="text-amber-600 font-semibold flex items-center gap-0.5">
                        <ShieldCheck className="w-2.5 h-2.5" /> Admin
                      </span>
                    ) : isTLOnly ? (
                      <span className="text-purple-600 font-semibold flex items-center gap-0.5">
                        <Crown className="w-2.5 h-2.5" /> Team Leader
                      </span>
                    ) : (
                      <span className="text-emerald-600 flex items-center gap-0.5">
                        <UserCheck className="w-2.5 h-2.5" /> IMS Authorized
                      </span>
                    )}
                  </span>
                </div>
              )}
            </div>

            {!collapsed && (
              <button
                onClick={onRequestLogout}
                className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                title="Sign Out"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {collapsed && (
          <button
            onClick={onRequestLogout}
            className="w-full flex justify-center p-2 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
            title="Sign Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>
    </aside>
  );
};
