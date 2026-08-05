import React from 'react';
import { Search, Bell, Plus, FileText } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Button } from '../ui';

interface HeaderProps {
  activeTab: string;
  onOpenCommandPalette: () => void;
  onNavigate: (tab: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onOpenCommandPalette,
  onNavigate
}) => {
  const { reminders } = useApp();

  const getBreadcrumbTitle = (tab: string) => {
    switch (tab) {
      case 'create-po': return 'PO Builder';
      case 'reminders': return 'Reminders & Notifications';
      case 'pos': return 'Purchase Orders & PDF History';
      default: return 'PO Builder';
    }
  };

  const pendingReminders = reminders.filter(r => r.status !== 'Completed').length;

  return (
    <header className="h-14 bg-white border-b border-slate-200/80 px-6 flex items-center justify-between sticky top-0 z-20 no-print backdrop-blur-md bg-white/90">
      {/* Left: Title & Breadcrumbs */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <FileText className="w-3.5 h-3.5 text-slate-500" />
          <span className="hover:text-slate-900 cursor-pointer font-medium transition-colors" onClick={() => onNavigate('create-po')}>
            ProcureFlow
          </span>
          <span className="text-slate-300">/</span>
          <span className="font-semibold text-slate-900">
            {getBreadcrumbTitle(activeTab)}
          </span>
        </div>
      </div>

      {/* Right Actions Bar */}
      <div className="flex items-center gap-3">
        {/* Command Palette Trigger Search Box */}
        <button
          onClick={onOpenCommandPalette}
          className="hidden sm:flex items-center gap-3 px-3 py-1.5 bg-slate-50/80 hover:bg-slate-100/80 border border-slate-200/60 rounded-lg text-xs text-slate-500 transition-all w-56 justify-between group"
        >
          <span className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 transition-colors" />
            <span>Search...</span>
          </span>
          <kbd className="px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 bg-white rounded border border-slate-200/60 font-mono">
            Ctrl+K
          </kbd>
        </button>

        {/* Quick New PO Action Button */}
        {activeTab !== 'create-po' && (
          <Button
            size="sm"
            onClick={() => onNavigate('create-po')}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            className="hidden md:inline-flex bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs rounded-lg px-3 py-1.5 transition-colors"
          >
            PO Builder
          </Button>
        )}

        {/* Reminders Notification Icon */}
        <button
          onClick={() => onNavigate('reminders')}
          className="relative p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          title="View Reminders"
        >
          <Bell className="w-4 h-4" />
          {pendingReminders > 0 && (
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-blue-600 ring-2 ring-white" />
          )}
        </button>

        {/* User Profile Avatar */}
        <div className="h-7 w-7 rounded-full bg-blue-600 text-white font-semibold text-xs flex items-center justify-center shadow-2xs">
          MI
        </div>
      </div>
    </header>
  );
};
