import React from 'react';
import {
  FolderKanban,
  Package,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Users,
  Search,
  X
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useInventory } from '../../context/InventoryContext';
import { useLocation, useNavigate } from 'react-router-dom';
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '../ui';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  onOpenSearch?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
  onOpenSearch,
}) => {
  const { user } = useAuth();
  const { projects, items } = useInventory();
  const navigate = useNavigate();
  const location = useLocation();

  const userMemberships = user?.memberships || user?.projectMemberships || [];
  const isCanManageUsers = !!user?.isAdmin || userMemberships.some((m) => m.role === 'TL');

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
      badge: 'Deprecated',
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

  return (
    <TooltipProvider delay={100}>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden no-print"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        aria-label="Primary navigation"
        className={`fixed inset-y-0 left-0 lg:static h-screen bg-sidebar text-sidebar-foreground flex flex-col transition-all duration-200 ease-in-out z-40 lg:z-30 flex-shrink-0 border-r border-sidebar-border no-print ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${collapsed ? 'lg:w-16 w-64' : 'w-64'}`}
      >
        {/* Collapse Toggle Button - Overlapping Border */}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:flex absolute top-1/2 -translate-y-1/2 -right-3 z-40 h-6 w-6 items-center justify-center rounded-full border border-sidebar-border bg-sidebar text-sidebar-foreground shadow-xs hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors cursor-pointer"
          title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
        >
          {collapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />}
        </button>

        {/* Brand Header */}
        <div className={`h-14 flex items-center justify-between border-b border-sidebar-border select-none transition-all ${
          collapsed ? 'lg:justify-center lg:px-2 px-4' : 'px-4'
        }`}>
          <button
            type="button"
            onClick={() => {
              navigate('/projects');
              onCloseMobile?.();
            }}
            className={`flex items-center rounded-lg hover:bg-sidebar-accent/50 transition-colors cursor-pointer text-left ${
              collapsed ? 'lg:justify-center lg:p-1 lg:w-auto gap-2.5 flex-1 p-1.5' : 'gap-2.5 overflow-hidden flex-1 p-1.5'
            }`}
          >
            <img
              src="/mipl.png"
              alt="Maharshi Industries IMS Logo"
              className="w-8 h-8 rounded-lg object-contain bg-white p-0.5 shadow-2xs flex-shrink-0 border border-sidebar-border"
            />
            {(!collapsed || mobileOpen) && (
              <div className={`flex flex-col truncate ${collapsed ? 'lg:hidden' : ''}`}>
                <span className="font-semibold text-sidebar-foreground tracking-tight text-xs leading-none flex items-center gap-1">
                  Inventory Management
                </span>
                <span className="text-[10px] text-muted-foreground truncate max-w-[140px] mt-0.5 font-medium">
                  Maharshi Industries Pvt. Ltd.
                </span>
              </div>
            )}
          </button>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="lg:hidden p-1.5 rounded-md text-slate-500 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation Content */}
        <div className="flex-1 py-4 px-3 space-y-4 overflow-y-auto flex flex-col">
          {/* Search Command Palette Trigger Button */}
          {!collapsed && (
            <div className="px-1 mb-2">
              <button
                type="button"
                onClick={() => onOpenSearch?.()}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border border-sidebar-border bg-sidebar/50 text-[11px] text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all cursor-pointer shadow-3xs"
              >
                <div className="flex items-center gap-2">
                  <Search className="w-3.5 h-3.5" />
                  <span>Search across IMS...</span>
                </div>
                <kbd className="pointer-events-none inline-flex h-4 select-none items-center gap-0.5 rounded border border-sidebar-border bg-muted px-1 font-mono text-[9px] font-medium text-muted-foreground opacity-100">
                  <span className="text-[8px]">Ctrl+</span>K
                </kbd>
              </button>
            </div>
          )}

          {/* Collapsed Search Icon Trigger */}
          {collapsed && (
            <div className="flex justify-center mb-2">
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      onClick={() => onOpenSearch?.()}
                      className="p-2 rounded-lg text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors cursor-pointer"
                    >
                      <Search className="w-4 h-4" />
                    </button>
                  }
                />
                <TooltipContent side="right" sideOffset={6}>
                  <span>Search across IMS (Ctrl+K)</span>
                </TooltipContent>
              </Tooltip>
            </div>
          )}

          {/* Flat navigation list */}
          <div className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = isTabActive(item.id);

              const buttonElement = (
                <button
                  key={item.id}
                  onClick={() => {
                    navigate(item.path);
                    onCloseMobile?.();
                  }}
                  className={`w-full flex items-center rounded-md text-xs font-medium transition-colors relative group cursor-pointer ${collapsed ? 'justify-center p-2.5' : 'gap-2.5 px-2.5 py-2'
                    } ${isActive
                      ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
                      : 'text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent/50'
                    }`}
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
                  {collapsed && item.badge !== undefined && (
                    <span className="absolute top-1 right-1 w-2 h-2 bg-sidebar-primary rounded-full" />
                  )}
                </button>
              );

              if (collapsed) {
                return (
                  <Tooltip key={item.id}>
                    <TooltipTrigger render={buttonElement} />
                    <TooltipContent side="right" sideOffset={6} className="flex items-center gap-1.5 font-medium">
                      <span>{item.label}</span>
                      {item.badge !== undefined && (
                        <span className="text-[10px] px-1 py-0.2 rounded bg-background/20 text-background font-mono">
                          {item.badge}
                        </span>
                      )}
                    </TooltipContent>
                  </Tooltip>
                );
              }

              return buttonElement;
            })}
          </div>
        </div>
      </aside>
    </TooltipProvider>
  );
};

