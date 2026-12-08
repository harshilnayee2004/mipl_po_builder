import React from 'react';
import { Users, LogOut, Package, FolderKanban, RefreshCw, ShieldCheck, Crown, UserCheck } from 'lucide-react';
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
  onRequestLogout: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onRequestLogout }) => {
  const { activeTab } = useInventory();
  const { user, logout } = useAuth();

  const userMemberships = user?.memberships || user?.projectMemberships || [];
  const isTLOnly = !user?.isAdmin && userMemberships.some((m) => m.role === 'TL');

  const getBreadcrumb = () => {
    switch (activeTab) {
      case 'projects':
        return { title: 'Projects Overview', icon: FolderKanban };
      case 'items':
        return { title: 'All Inventory Registry', icon: Package };
      case 'po-sync':
        return { title: 'PO Synchronization', icon: RefreshCw };
      case 'users':
        return { title: 'User Directory', icon: Users };
      default:
        return { title: 'Inventory Management', icon: Package };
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
    <header className="h-14 bg-background/95 border-b border-border/80 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-20 flex-shrink-0 no-print backdrop-blur-md">
      {/* Title & Breadcrumb Trail */}
      <div className="flex items-center gap-3">
        <div className="p-1.5 bg-muted text-muted-foreground border border-border/40 rounded-md">
          <Icon className="w-4 h-4" />
        </div>
        <div className="flex items-center gap-2 text-xs font-medium select-none">
          <span className="text-muted-foreground/80 hover:text-foreground transition-colors cursor-pointer" onClick={() => window.location.href = '/projects'}>
            Inventory
          </span>
          <span className="text-muted-foreground/40">/</span>
          <span className="font-semibold text-foreground">
            {current.title}
          </span>
        </div>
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
            <div className="h-8 w-8 rounded-full bg-linear-to-br from-indigo-500 to-blue-600 text-white font-bold text-xs flex items-center justify-center shadow-3xs select-none">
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
