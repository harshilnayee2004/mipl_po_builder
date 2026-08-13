import React from 'react';
import { Users, LogOut, Package, FolderKanban, Layers, RefreshCw } from 'lucide-react';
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
      case 'general':
        return { title: 'General Inventory Items', icon: Layers };
      case 'items':
        return { title: 'All Inventory Registry', icon: Package };
      case 'po-sync':
        return { title: 'PO Synchronization Boundary', icon: RefreshCw };
      case 'users':
        return { title: 'User Directory & Permissions', icon: Users };
      default:
        return { title: 'Inventory Management System', icon: Package };
    }
  };

  const current = getBreadcrumb();
  const Icon = current.icon;

  return (
    <header className="h-14 bg-white border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between z-20 flex-shrink-0 shadow-2xs">
      
      {/* Title & Breadcrumb */}
      <div className="flex items-center gap-2">
        <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600 border border-blue-100">
          <Icon className="w-4 h-4" />
        </div>
        <h2 className="text-sm font-bold text-slate-900">{current.title}</h2>
      </div>

      {/* Action Controls */}
      <div className="flex items-center gap-3">

        {/* Sign Out Button */}
        <button
          onClick={onRequestLogout}
          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
          title="Sign Out"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>

    </header>
  );
};
