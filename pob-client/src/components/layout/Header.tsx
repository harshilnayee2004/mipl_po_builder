import React, { useState, useEffect } from 'react';
import { Search, FileText, Download, LogOut, Database } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { ImportLocalModal } from '../ImportLocalModal';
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
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const canImportLocal = Boolean(user?.isAdmin || user?.hasPoAccess);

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
    <header className="h-14 bg-background/95 border-b border-border/80 px-6 flex items-center justify-between sticky top-0 z-20 no-print backdrop-blur-md">
      {/* Left: Title & Breadcrumbs */}
      <div className="flex items-center gap-3">
        <div className="p-1.5 bg-muted text-muted-foreground border border-border/40 rounded-md">
          <FileText className="w-4 h-4" />
        </div>
        <div className="flex items-center gap-2 text-xs font-medium select-none">
          <span className="text-muted-foreground/80 hover:text-foreground transition-colors cursor-pointer font-medium" onClick={() => onNavigate('create-po')}>
            PO Builder
          </span>
          <span className="text-muted-foreground/40">/</span>
          <span className="font-semibold text-foreground">
            {getBreadcrumbTitle(activeTab)}
          </span>
        </div>
      </div>

      {/* Right Actions Bar */}
      <div className="flex items-center gap-3">

        {/* Download / Install Desktop App Button */}
        {!isStandalone && !isInstalled && deferredPrompt && (
          <Button
            onClick={handleInstallClick}
            variant="outline"
            size="sm"
            className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md border border-border bg-background hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all cursor-pointer shadow-3xs"
            title="Install PO Builder as Desktop Application"
          >
            <Download className="w-3.5 h-3.5 text-muted-foreground" />
            <span>Install App</span>
          </Button>
        )}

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
                <p className="font-bold text-foreground truncate text-xs">{user?.name || 'Maharshi Admin'}</p>
                <p className="text-muted-foreground text-[11px] font-normal truncate mt-0.5">{user?.email || 'admin@maharshi.com'}</p>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator className="my-1 border-t border-border" />
            {canImportLocal && (
              <>
                <DropdownMenuItem
                  className="cursor-pointer font-medium px-3 py-2 text-xs text-slate-700 hover:bg-slate-100 transition-colors flex items-center rounded-sm"
                  onClick={() => setIsImportModalOpen(true)}
                >
                  <Database className="w-3.5 h-3.5 mr-2 text-blue-600" />
                  <span>Import old browser data</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator className="my-1 border-t border-border" />
              </>
            )}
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

      <ImportLocalModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
      />
    </header>
  );
};
export default Header;
