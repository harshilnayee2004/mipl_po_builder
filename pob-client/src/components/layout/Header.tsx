import React, { useState, useEffect } from 'react';
import { Search, FileText, Download, LogOut } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import {
  Button,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuItem,
  DropdownMenuGroup,
} from '../ui';

interface HeaderProps {
  activeTab: string;
  onOpenCommandPalette: () => void;
  onNavigate: (tab: string) => void;
  onRequestLogout?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onOpenCommandPalette,
  onNavigate,
  onRequestLogout
}) => {
  const { showToast } = useApp();
  const { user, logout } = useAuth();
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    // Check if running as standalone app
    const checkStandalone = window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as any).standalone === true;
    setIsStandalone(checkStandalone);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      showToast('PO Builder Desktop App installed successfully!', 'success');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [showToast]);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        showToast('App installation started!', 'success');
      }
      setDeferredPrompt(null);
    } else if (isStandalone || isInstalled) {
      showToast('App is already installed and running as a desktop app!', 'info');
    } else {
      showToast('To install PO Builder: Click the Install icon in your browser address bar or Menu → Save and Share → Install page as app.', 'info');
    }
  };

  const getBreadcrumbTitle = (tab: string) => {
    switch (tab) {
      case 'create-po': return 'PO Builder';
      case 'po-history': return 'PO History & Management';
      case 'reminders': return 'Reminders & Notifications';
      default: return 'PO Builder';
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

  return (
    <header className="h-14 bg-white border-b border-slate-200/80 px-6 flex items-center justify-between sticky top-0 z-20 no-print backdrop-blur-md bg-white/90">
      {/* Left: Title & Breadcrumbs */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <FileText className="w-3.5 h-3.5 text-slate-500" />
          <span className="hover:text-slate-900 cursor-pointer font-medium transition-colors" onClick={() => onNavigate('create-po')}>
            PO Builder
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
          className="hidden sm:flex items-center gap-3 px-3 py-1.5 bg-slate-50/80 hover:bg-slate-100/80 border border-slate-200/60 rounded-lg text-xs text-slate-500 transition-all w-52 justify-between group"
        >
          <span className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 transition-colors" />
            <span>Search...</span>
          </span>
          <kbd className="px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 bg-white rounded border border-slate-200/60 font-mono">
            Ctrl+K
          </kbd>
        </button>

        {/* Download / Install Desktop App Button */}
        {!isStandalone && !isInstalled && deferredPrompt && (
          <Button
            onClick={handleInstallClick}
            variant="outline"
            size="sm"
            className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border-blue-200 bg-blue-50/60 hover:bg-blue-100 text-blue-700 hover:text-blue-800 transition-all shadow-2xs"
            title="Install PO Builder as Desktop Application"
          >
            <Download className="w-3.5 h-3.5 text-blue-600" />
            <span>Install App</span>
          </Button>
        )}

        {/* User Profile Dropdown Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <button
                className="flex items-center gap-2 p-1 rounded-lg hover:bg-slate-100 transition-colors outline-none cursor-pointer"
                title="User Profile & Settings"
              />
            }
          >
            <div className="h-8 w-8 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center shadow-2xs">
              {getInitials(user?.name)}
            </div>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 p-1">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="px-3 py-2">
                <p className="font-bold text-slate-900 truncate text-xs">{user?.name || 'Maharshi Admin'}</p>
                <p className="text-slate-500 text-[11px] font-normal truncate mt-0.5">{user?.email || 'admin@maharshi.com'}</p>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              className="cursor-pointer font-medium px-3 py-2 text-xs"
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

