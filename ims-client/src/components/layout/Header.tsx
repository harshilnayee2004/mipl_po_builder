import React from 'react';
import { Users, LogOut, Package, FolderKanban, Layers, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useInventory } from '../../context/InventoryContext';

interface HeaderProps {
  onOpenUserManagement: () => void;
  onRequestLogout: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenUserManagement, onRequestLogout }) => {
  const { user } = useAuth();
  const { activeTab, setActiveTab } = useInventory();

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
        {user?.isAdmin && (
          <button
            onClick={onOpenUserManagement}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 hover:text-slate-900 border border-slate-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-blue-600" />
            <span className="hidden sm:inline">Manage Users & Permissions</span>
          </button>
        )}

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
