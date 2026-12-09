import React from 'react';
import { Users, LogOut, Package, FolderKanban, RefreshCw, ShieldCheck, Crown, UserCheck, Menu } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useInventory } from '../../context/InventoryContext';
import { useAuth } from '../../context/AuthContext';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuItem,
  DropdownMenuGroup,
} from '../ui';

interface HeaderProps {
  onOpenMobileMenu?: () => void;
  onRequestLogout: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenMobileMenu, onRequestLogout }) => {
  const { activeTab, projects, selectedProjectId } = useInventory();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const userMemberships = user?.memberships || user?.projectMemberships || [];
  const isTLOnly = !user?.isAdmin && userMemberships.some((m) => m.role === 'TL');

  const activeProject =
    selectedProjectId && selectedProjectId !== 'ALL' && selectedProjectId !== 'GENERAL'
      ? projects.find((p) => p.id === selectedProjectId)
      : undefined;

  const getBreadcrumb = () => {
    const path = location.pathname;
    if (path.startsWith('/projects/') && path.endsWith('/items')) {
      return {
        icon: Package,
        crumbs: [
          { label: 'Projects', path: '/projects' },
          { label: activeProject ? `${activeProject.name} (${activeProject.code})` : 'Project Items' },
        ],
      };
    }
    switch (activeTab) {
      case 'projects':
        return { icon: FolderKanban, crumbs: [{ label: 'Projects' }] };
      case 'items':
        return { icon: Package, crumbs: [{ label: 'All Inventory Items' }] };
      case 'po-sync':
        return { icon: RefreshCw, crumbs: [{ label: 'PO Synchronization (Deprecated)' }] };
      case 'users':
        return { icon: Users, crumbs: [{ label: 'User Directory' }] };
      default:
        return { icon: Package, crumbs: [{ label: 'Inventory' }] };
    }
  };

  const getInitials = (name?: string) => {
    if (!name) return 'MI';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const current = getBreadcrumb();
  const Icon = current.icon;

  return (
    <header className="h-14 bg-white border-b border-border px-4 sm:px-6 flex items-center justify-between sticky top-0 z-20 flex-shrink-0 no-print">
      {/* Mobile Drawer Toggle & Breadcrumb Trail */}
      <div className="flex items-center gap-2.5 min-w-0">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden p-1.5 rounded-md border border-border text-slate-600 hover:bg-slate-50"
          >
            <Menu className="w-4 h-4" />
          </button>
        )}
        <div className="hidden sm:flex p-1.5 bg-muted text-muted-foreground border border-border rounded-md">
          <Icon className="w-4 h-4" />
        </div>
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-medium select-none truncate">
          <button
            type="button"
            className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            onClick={() => navigate('/projects')}
          >
            Inventory
          </button>
          {current.crumbs.map((crumb, idx) => (
            <React.Fragment key={crumb.label}>
              <span className="text-muted-foreground/50">/</span>
              {crumb.path && idx < current.crumbs.length - 1 ? (
                <button
                  type="button"
                  onClick={() => navigate(crumb.path!)}
                  className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  {crumb.label}
                </button>
              ) : (
                <span className="font-semibold text-foreground truncate">{crumb.label}</span>
              )}
            </React.Fragment>
          ))}
        </nav>
      </div>

      {/* Action Controls */}
      <div className="flex items-center gap-3">
        {/* User Profile Dropdown Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <button
                className="flex items-center gap-2 p-1 rounded-md hover:bg-sidebar-accent transition-colors outline-none cursor-pointer"
                title="User Profile & Settings"
              />
            }
          >
            <div className="h-8 w-8 rounded-full bg-primary text-primary-foreground font-semibold text-xs flex items-center justify-center select-none">
              {getInitials(user?.name)}
            </div>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 p-1 border border-border bg-popover text-popover-foreground rounded-md shadow-md animate-in fade-in-50 duration-100">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="px-3 py-2">
                <p className="font-bold text-foreground truncate text-xs">{user?.name || 'Maharshi User'}</p>
                <p className="text-muted-foreground text-[11px] font-normal truncate mt-0.5">{user?.email || 'user@maharshi.com'}</p>
                <div className="mt-1.5 pt-1.5 border-t border-border/50 text-[10px] text-muted-foreground">
                  {user?.isAdmin ? (
                    <span className="text-amber-600 font-semibold flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" /> System Administrator
                    </span>
                  ) : isTLOnly ? (
                    <span className="text-purple-600 font-semibold flex items-center gap-1">
                      <Crown className="w-3 h-3" /> Team Leader
                    </span>
                  ) : (
                    <span className="text-emerald-600 font-medium flex items-center gap-1">
                      <UserCheck className="w-3 h-3" /> IMS Authorized
                    </span>
                  )}
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator className="my-1 border-t border-border" />
            <DropdownMenuItem
              variant="destructive"
              className="cursor-pointer font-medium px-3 py-2 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition-colors flex items-center rounded-sm"
              onClick={() => {
                if (onRequestLogout) {
                  onRequestLogout();
                } else {
                  logout();
                }
              }}
            >
              <LogOut className="w-3.5 h-3.5 mr-2 text-rose-600" />
              <span>Sign Out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
};
export default Header;
