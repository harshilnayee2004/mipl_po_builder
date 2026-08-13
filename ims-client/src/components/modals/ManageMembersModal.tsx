import React, { useState, useEffect } from 'react';
import { Users, UserPlus, Trash2, Shield, Eye, Loader2 } from 'lucide-react';
import type { Project, User } from '../../types/inventory';
import { inventoryApi } from '../../services/inventoryApi';
import { useInventory } from '../../context/InventoryContext';

// shadcn UI Components
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface ManageMembersModalProps {
  project: Project | null;
  isOpen: boolean;
  onClose: () => void;
}

export const ManageMembersModal: React.FC<ManageMembersModalProps> = ({ project, isOpen, onClose }) => {
  const { showToast, refreshProjects } = useInventory();

  const [members, setMembers] = useState<Project['members']>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [selectedRole, setSelectedRole] = useState<'VIEWER' | 'EDITOR'>('VIEWER');

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isAdding, setIsAdding] = useState<boolean>(false);

  useEffect(() => {
    if (project && isOpen) {
      setMembers(project.members || []);
      loadData();
    }
  }, [project, isOpen]);

  const loadData = async () => {
    if (!project) return;
    setIsLoading(true);
    try {
      const fullProject = await inventoryApi.getProject(project.id);
      setMembers(fullProject.members || []);

      const users = await inventoryApi.getUsers();
      setAllUsers(users);
    } catch (err: any) {
      console.warn('Error loading members/users:', err);
    } finally {
      setIsLoading(false);
    }
  };

  if (!project) return null;

  const assignedUserIds = new Set(members?.map((m) => m.userId) || []);
  const availableUsers = allUsers.filter((u) => !assignedUserIds.has(u.id));

  const handleAddMember = async () => {
    if (!selectedUserId) return;
    setIsAdding(true);
    try {
      const newMember = await inventoryApi.addOrUpdateMember(project.id, selectedUserId, selectedRole);
      showToast(`User assigned to project as ${selectedRole}`, 'success');
      setMembers((prev) => [...(prev || []).filter((m) => m.userId !== selectedUserId), newMember]);
      setSelectedUserId('');
      await refreshProjects();
    } catch (err: any) {
      showToast(err.message || 'Failed to add member', 'error');
    } finally {
      setIsAdding(false);
    }
  };

  const handleUpdateRole = async (userId: string, newRole: 'VIEWER' | 'EDITOR') => {
    try {
      const updated = await inventoryApi.addOrUpdateMember(project.id, userId, newRole);
      setMembers((prev) => (prev || []).map((m) => (m.userId === userId ? updated : m)));
      showToast(`Role updated to ${newRole}`, 'success');
      await refreshProjects();
    } catch (err: any) {
      showToast(err.message || 'Failed to update role', 'error');
    }
  };

  const handleRemoveMember = async (userId: string) => {
    try {
      await inventoryApi.removeMember(project.id, userId);
      setMembers((prev) => (prev || []).filter((m) => m.userId !== userId));
      showToast('Member removed from project', 'info');
      await refreshProjects();
    } catch (err: any) {
      showToast(err.message || 'Failed to remove member', 'error');
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent maxWidth="xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="text-base font-bold">Project Access & Permissions</div>
              <div className="text-xs text-muted-foreground font-normal">{project.name} ({project.code})</div>
            </div>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 py-2">
          
          {/* Add New Member Section */}
          <div className="p-4 bg-muted/50 border border-border rounded-xl space-y-3">
            <h4 className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
              <UserPlus className="w-4 h-4 text-primary" />
              <span>Assign User to Project</span>
            </h4>

            <div className="flex flex-col sm:flex-row gap-2">
              <Select value={selectedUserId} onValueChange={(val) => setSelectedUserId(val)}>
                <SelectTrigger className="flex-1 h-10 text-xs">
                  <SelectValue placeholder="Select team member..." />
                </SelectTrigger>
                <SelectContent>
                  {availableUsers.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.name} ({u.email})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={selectedRole} onValueChange={(val) => setSelectedRole(val as 'VIEWER' | 'EDITOR')}>
                <SelectTrigger className="w-32 h-10 text-xs">
                  <SelectValue placeholder="Role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="VIEWER">Viewer</SelectItem>
                  <SelectItem value="EDITOR">Editor</SelectItem>
                </SelectContent>
              </Select>

              <Button
                onClick={handleAddMember}
                disabled={!selectedUserId || isAdding}
                isLoading={isAdding}
                size="sm"
                className="h-10"
              >
                Assign
              </Button>
            </div>
          </div>

          {/* Members List Table */}
          <div>
            <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-3">
              Assigned Project Members ({members?.length || 0})
            </h4>

            {isLoading ? (
              <div className="p-8 text-center text-muted-foreground">
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                <p className="text-xs font-medium">Loading members...</p>
              </div>
            ) : members?.length === 0 ? (
              <div className="p-6 text-center bg-muted/40 rounded-xl border border-border text-muted-foreground text-xs font-medium">
                No users explicitly assigned. System Administrators retain full Editor access.
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {members?.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between p-3 bg-card border border-border rounded-xl text-xs shadow-2xs"
                  >
                    <div>
                      <div className="font-bold text-foreground">{member.user?.name}</div>
                      <div className="text-muted-foreground text-[11px] font-medium">{member.user?.email}</div>
                    </div>

                    <div className="flex items-center gap-3">
                      {/* Role selector */}
                      <Select
                        value={member.role}
                        onValueChange={(val) => handleUpdateRole(member.userId, val as 'VIEWER' | 'EDITOR')}
                      >
                        <SelectTrigger className="w-28 h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="VIEWER">Viewer</SelectItem>
                          <SelectItem value="EDITOR">Editor</SelectItem>
                        </SelectContent>
                      </Select>

                      {/* Delete */}
                      <Button
                        onClick={() => handleRemoveMember(member.userId)}
                        variant="ghost"
                        size="icon-xs"
                        className="hover:bg-destructive/10 hover:text-destructive"
                        title="Remove member"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      </DialogContent>
    </Dialog>
  );
};
