import React from 'react';
import { ShieldX, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

// shadcn UI Components
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export const AccessDeniedView: React.FC = () => {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-muted/30 flex items-center justify-center p-4">
      <Card className="max-w-md w-full p-8 text-center shadow-sm">
        <div className="w-16 h-16 rounded-2xl bg-destructive/10 border border-destructive/20 text-destructive flex items-center justify-center mx-auto mb-4">
          <ShieldX className="w-8 h-8" />
        </div>

        <h2 className="text-xl font-bold text-foreground mb-2">Access Restricted</h2>
        
        <p className="text-xs text-muted-foreground mb-6 leading-relaxed">
          Hello <span className="text-foreground font-semibold">{user?.name || user?.email}</span>. You currently do not have permission to access the <span className="text-primary font-semibold">Inventory Management System (IMS)</span>.
        </p>

        <div className="p-4 bg-muted/60 rounded-xl border border-border text-xs text-foreground mb-6 text-left space-y-1.5 font-medium">
          <p className="font-bold text-foreground">What does this mean?</p>
          <p className="text-muted-foreground">• Module access for Inventory Management is controlled separately from PO Builder.</p>
          <p className="text-muted-foreground">• Contact your system administrator to grant your account <code className="bg-background px-1 py-0.5 rounded text-primary font-mono text-[11px] border border-border">hasImsAccess</code> permission.</p>
        </div>

        <Button
          onClick={logout}
          size="lg"
          className="w-full bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs"
          leftIcon={<LogOut className="w-4 h-4" />}
        >
          Sign Out
        </Button>
      </Card>
    </div>
  );
};
