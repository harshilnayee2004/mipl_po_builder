import React from 'react';
import { Users, LogOut, Package, FolderKanban, RefreshCw } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';

interface HeaderProps {
  onRequestLogout: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onRequestLogout }) => {
  const { activeTab } = useInventory();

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
        {/* Sign Out Button - Shadcn ghost style */}
        <button
          onClick={onRequestLogout}
          className="p-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-md transition-colors cursor-pointer"
          title="Sign Out"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
export default Header;
