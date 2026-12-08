import React, { useState, useEffect, useCallback } from 'react';
import { Users, Shield, ShieldCheck, Loader2 } from 'lucide-react';
import type { User } from '../../types/inventory';
import { inventoryApi } from '../../services/inventoryApi';
import { useInventory } from '../../context/InventoryContext';

// shadcn UI Components
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface UserManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const UserManagementModal: React.FC<UserManagementModalProps> = ({ isOpen, onClose }) => {
  const { showToast } = useInventory();

  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // New User Form State
  const [_showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isAdmin, _setIsAdmin] = useState(false);
  const [hasPoAccess, _setHasPoAccess] = useState(true);
  const [hasImsAccess, _setHasImsAccess] = useState(true);
  const [_isSubmitting, setIsSubmitting] = useState(false);

  const loadUsers = useCallback(async () => {
    setIsLoading(true);
    try {
      const list = await inventoryApi.getUsers();
      setUsers(list);
    } catch (err: any) {
      showToast(err.message || 'Failed to load users', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (isOpen) {
      loadUsers();
    }
  }, [isOpen, loadUsers]);

  const _handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !password) return;

    setIsSubmitting(true);
    try {
      const newUser = await inventoryApi.createUser({
        name: name.trim(),
        email: email.trim(),
        password,
        isAdmin,
        hasPoAccess,
        hasImsAccess,
      });

      showToast(`User '${newUser.name}' created successfully!`, 'success');
      setUsers((prev) => [newUser, ...prev]);
      setShowAddForm(false);
      setName('');
      setEmail('');
      setPassword('');
    } catch (err: any) {
      showToast(err.message || 'Failed to create user', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleFlag = async (
    user: User,
    field: 'hasPoAccess' | 'hasImsAccess' | 'isAdmin'
  ) => {
    const newValue = !user[field];
    try {
      const updated = await inventoryApi.updateUser(user.id, {
        [field]: newValue,
      });

      setUsers((prev) => prev.map((u) => (u.id === user.id ? updated : u)));
      showToast(`Updated ${field} for ${user.name}`, 'info');
    } catch (err: any) {
      showToast(err.message || 'Failed to update user', 'error');
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent maxWidth="4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="text-base font-bold">System User Management & Module Access</div>
              <div className="text-xs text-muted-foreground font-normal">Control module level permissions (PO Builder & Inventory Management)</div>
            </div>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 py-2 max-h-[80vh] overflow-y-auto">
          
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-foreground">User Accounts ({users.length})</h4>
            <span className="text-xs text-muted-foreground font-normal">Users automatically appear once logged in</span>
          </div>


          {/* User List Table */}
          {isLoading ? (
            <div className="p-8 text-center text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
              <p className="text-xs font-medium">Loading user registry...</p>
            </div>
          ) : (
            <div className="space-y-2">
              {users.map((u) => (
                <div
                  key={u.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 bg-card border border-border rounded-xl gap-3 text-xs shadow-2xs"
                >
                  <div>
                    <div className="font-bold text-foreground flex items-center gap-2">
                      {u.name}
                      {u.isAdmin && (
                        <Badge variant="warning" className="text-[10px]">
                          <ShieldCheck className="w-3 h-3 mr-1 text-amber-600" /> System Admin
                        </Badge>
                      )}
                    </div>
                    <div className="text-muted-foreground text-[11px] font-medium">{u.email}</div>
                  </div>

                  {/* Module Toggle Badges */}
                  <div className="flex items-center gap-2">
                    <Button
                      onClick={() => handleToggleFlag(u, 'hasPoAccess')}
                      variant={u.hasPoAccess ? "outline" : "ghost"}
                      size="sm"
                      className={`text-xs ${u.hasPoAccess ? 'border-blue-200 text-blue-700 bg-blue-50' : 'text-muted-foreground'}`}
                    >
                      PO Builder: {u.hasPoAccess ? 'Allowed' : 'Disabled'}
                    </Button>

                    <Button
                      onClick={() => handleToggleFlag(u, 'hasImsAccess')}
                      variant={u.hasImsAccess ? "outline" : "ghost"}
                      size="sm"
                      className={`text-xs ${u.hasImsAccess ? 'border-indigo-200 text-indigo-700 bg-indigo-50' : 'text-muted-foreground'}`}
                    >
                      Inventory: {u.hasImsAccess ? 'Allowed' : 'Disabled'}
                    </Button>

                    <Button
                      onClick={() => handleToggleFlag(u, 'isAdmin')}
                      variant={u.isAdmin ? "outline" : "ghost"}
                      size="icon-sm"
                      className={u.isAdmin ? 'border-amber-200 text-amber-700 bg-amber-50' : 'text-muted-foreground'}
                      title="Toggle System Admin Role"
                    >
                      <Shield className="w-4 h-4" />
                    </Button>
                  </div>

                </div>
              ))}
            </div>
          )}

        </div>
      </DialogContent>
    </Dialog>
  );
};
