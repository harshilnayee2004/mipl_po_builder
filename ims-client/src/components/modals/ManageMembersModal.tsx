import { UserPlus, Trash2, Loader2, ShieldCheck, AlertCircle } from 'lucide-react';
import type { Project, User as InventoryUser } from '../../types/inventory';
import { inventoryApi } from '../../services/inventoryApi';
import { useInventory } from '../../context/InventoryContext';

// shadcn UI Components
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useCallback, useEffect, useState } from 'react';

interface ManageMembersModalProps {
  project: Project | null;
  isOpen: boolean;
  onClose: () => void;
}

const getInitials = (name?: string) => {
  if (!name) return 'U';
  const parts = name.trim().split(' ');
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
};

export const ManageMembersModal: React.FC<ManageMembersModalProps> = ({ project, isOpen, onClose }) => {
  const { showToast, refreshProjects } = useInventory();

  const [members, setMembers] = useState<Project['members']>([]);
  const [allUsers, setAllUsers] = useState<InventoryUser[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [selectedRole, setSelectedRole] = useState<'TL' | 'EDITOR' | 'VIEWER'>('VIEWER');

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isAdding, setIsAdding] = useState<boolean>(false);

  const loadData = useCallback(async () => {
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
  }, [project]);

  const [activeProject, setActiveProject] = useState<Project | null>(project);

  useEffect(() => {
    if (project) {
      setActiveProject(project);
    }
  }, [project]);

  useEffect(() => {
    if (activeProject && isOpen) {
      setMembers(activeProject.members || []);
      loadData();
    }
  }, [activeProject, isOpen, loadData]);

  const currentProj = project || activeProject;
  const assignedUserIds = new Set(members?.map((m) => m.userId) || []);
  const availableUsers = allUsers.filter((u) => !assignedUserIds.has(u.id));

  const handleAddMember = async () => {
    if (!selectedUserId || !currentProj) return;
    setIsAdding(true);
    try {
      await inventoryApi.addOrUpdateMember(currentProj.id, selectedUserId, selectedRole);
      showToast(`User assigned as ${selectedRole === 'TL' ? 'Team Leader' : selectedRole}`, 'success');
      loadData();
      setSelectedUserId('');
      await refreshProjects();
    } catch (err: any) {
      showToast(err.message || 'Failed to add member', 'error');
    } finally {
      setIsAdding(false);
    }
  };

  const handleUpdateRole = async (userId: string, newRole: 'TL' | 'EDITOR' | 'VIEWER') => {
    if (!currentProj) return;
    try {
      await inventoryApi.addOrUpdateMember(currentProj.id, userId, newRole);
      showToast(`Role updated to ${newRole === 'TL' ? 'Team Leader' : newRole}`, 'success');
      loadData();
      await refreshProjects();
    } catch (err: any) {
      showToast(err.message || 'Failed to update role', 'error');
    }
  };

  const handleRemoveMember = async (userId: string) => {
    if (!currentProj) return;
    try {
      await inventoryApi.removeMember(currentProj.id, userId);
      setMembers((prev) => (prev || []).filter((m) => m.userId !== userId));
      showToast('Member removed from project', 'info');
      await refreshProjects();
    } catch (err: any) {
      showToast(err.message || 'Failed to remove member', 'error');
    }
  };

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full sm:w-[540px] sm:max-w-none flex flex-col h-full p-6">
        {/* Sheet Header */}
        <SheetHeader className="p-0 border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-primary/10 text-primary">
              <ShieldCheck className="size-5" />
            </div>
            <div className="space-y-1">
              <SheetTitle className="text-base font-semibold leading-none tracking-tight">
                Project Access & Permissions
              </SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground flex items-center gap-1.5 pt-0.5">
                <span>Managing member roles for</span>
                <span className="font-semibold text-foreground">{currentProj?.name || 'Project'}</span>
                {currentProj?.code && (
                  <Badge variant="outline" className="font-mono text-[10px] px-1.5 py-0">
                    {currentProj.code}
                  </Badge>
                )}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        {/* Sheet Body */}
        <div className="flex-1 overflow-y-auto space-y-5 py-3 pr-1">
          {/* Add New Member Section */}
          <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-3">
            <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <UserPlus className="size-3.5 text-primary" />
              <span>Assign New Team Member</span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <Select value={selectedUserId} onValueChange={(val) => setSelectedUserId(val)}>
                <SelectTrigger className="flex-1 h-9 text-xs bg-background">
                  <SelectValue placeholder="Select team member..." />
                </SelectTrigger>
                <SelectContent>
                  {availableUsers.length === 0 ? (
                    <SelectItem value="_none" disabled className="text-xs text-muted-foreground">
                      All available users assigned
                    </SelectItem>
                  ) : (
                    availableUsers.map((u) => (
                      <SelectItem key={u.id} value={u.id} className="text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{u.name}</span>
                          <span className="text-[11px] text-muted-foreground">({u.email})</span>
                        </div>
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>

              <Select
                value={selectedRole}
                onValueChange={(val) => setSelectedRole(val as 'TL' | 'EDITOR' | 'VIEWER')}
              >
                <SelectTrigger className="w-full sm:w-36 h-9 text-xs bg-background">
                  <SelectValue placeholder="Role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="VIEWER">Viewer</SelectItem>
                  <SelectItem value="EDITOR">Editor</SelectItem>
                  <SelectItem value="TL">Team Leader (TL)</SelectItem>
                </SelectContent>
              </Select>

              <Button
                onClick={handleAddMember}
                disabled={!selectedUserId || isAdding}
                className="h-9 px-4 font-medium"
              >
                {isAdding ? <Loader2 className="size-3.5 animate-spin" /> : 'Assign'}
              </Button>
            </div>
          </div>

          {/* Assigned Members List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">
                Assigned Project Members
              </span>
              <Badge variant="secondary" className="font-mono text-[10px] px-2 py-0.5">
                {members?.length || 0}
              </Badge>
            </div>

            {isLoading ? (
              <div className="flex flex-col items-center justify-center p-8 text-muted-foreground rounded-xl border border-border/60">
                <Loader2 className="size-5 animate-spin text-primary mb-2" />
                <p className="text-xs font-medium">Loading project members...</p>
              </div>
            ) : members?.length === 0 ? (
              <div className="flex items-center gap-3 p-4 rounded-xl border border-dashed border-border bg-muted/20 text-muted-foreground text-xs">
                <AlertCircle className="size-4 shrink-0 text-muted-foreground/70" />
                <div>
                  <p className="font-medium text-foreground text-xs">No explicit member assignments</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    System Administrators retain full management access.
                  </p>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-border/60 rounded-xl border border-border bg-card overflow-hidden">
                {members?.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between p-3.5 transition-colors hover:bg-muted/40"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar size="sm">
                        <AvatarFallback className="text-[10px] font-semibold bg-primary/10 text-primary">
                          {getInitials(member.user?.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-foreground truncate">
                            {member.user?.name}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground truncate">{member.user?.email}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Select
                        value={member.role}
                        onValueChange={(val) =>
                          handleUpdateRole(member.userId, val as 'TL' | 'EDITOR' | 'VIEWER')
                        }
                      >
                        <SelectTrigger className="w-32 h-8 text-[11px] bg-background">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="VIEWER">Viewer</SelectItem>
                          <SelectItem value="EDITOR">Editor</SelectItem>
                          <SelectItem value="TL">Team Leader (TL)</SelectItem>
                        </SelectContent>
                      </Select>

                      <Button
                        onClick={() => handleRemoveMember(member.userId)}
                        variant="ghost"
                        size="icon-sm"
                        className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        title="Remove member"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sheet Footer */}
        <SheetFooter className="p-0 border-t border-border pt-4 mt-auto">
          <Button variant="outline" onClick={onClose} className="w-full">
            Done
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
};
