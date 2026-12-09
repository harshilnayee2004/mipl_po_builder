import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Users,
  ShieldCheck,
  Search,
  Loader2,
  FolderOpen,
  Lock,
  Mail,
  User as UserIcon,
  KeyRound,
  X,
  Plus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useInventory } from '../context/InventoryContext';
import type { User, ProjectRole } from '../types/inventory';
import { inventoryApi } from '../services/inventoryApi';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Switch, LoadingState, EmptyState, ErrorState } from '@/components/ui';

interface ProjectAssignment {
  projectId: string;
  role: ProjectRole;
}

export const UsersPage: React.FC = () => {
  const { user: currentUser } = useAuth();
  const { showToast, projects, refreshProjects } = useInventory();

  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [projectFilter, setProjectFilter] = useState<string>('ALL');

  // Manage User modal
  const [managingUser, setManagingUser] = useState<User | null>(null);
  const [assignProjectId, setAssignProjectId] = useState<string>('');
  const [assignRole, setAssignRole] = useState<ProjectRole>('EDITOR');
  const [isAssigning, setIsAssigning] = useState<boolean>(false);

  // Edit account fields (inside manage dialog)
  const [editName, setEditName] = useState<string>('');
  const [editPassword, setEditPassword] = useState<string>('');
  const [editPoAccess, setEditPoAccess] = useState<boolean>(false);
  const [editImsAccess, setEditImsAccess] = useState<boolean>(true);
  const [isSavingAccount, setIsSavingAccount] = useState<boolean>(false);

  // Add User modal
  const [isAddUserOpen, setIsAddUserOpen] = useState<boolean>(false);
  const [newUserName, setNewUserName] = useState<string>('');
  const [newUserEmail, setNewUserEmail] = useState<string>('');
  const [newUserPassword, setNewUserPassword] = useState<string>('');
  const [newUserIsAdmin, setNewUserIsAdmin] = useState<boolean>(false);
  const [newUserHasPoAccess, setNewUserHasPoAccess] = useState<boolean>(false);
  const [newUserHasImsAccess, setNewUserHasImsAccess] = useState<boolean>(true);
  const [projectAssignments, setProjectAssignments] = useState<ProjectAssignment[]>([]);
  const [isCreatingUser, setIsCreatingUser] = useState<boolean>(false);
  const creatingRef = useRef(false);
  const [adminPasswordConfirm, setAdminPasswordConfirm] = useState<string>('');
  const [addUserError, setAddUserError] = useState<string | null>(null);
  const [addFieldErrors, setAddFieldErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
    adminPassword?: string;
  }>({});

  const userMemberships = currentUser?.memberships || currentUser?.projectMemberships || [];
  const isSystemAdmin = !!currentUser?.isAdmin;
  const isTL = !isSystemAdmin && userMemberships.some((m) => m.role === 'TL');
  const tlProjectIds = userMemberships.filter((m) => m.role === 'TL').map((m) => m.projectId);
  const tlProjects = projects.filter((p) => tlProjectIds.includes(p.id));

  const loadUsers = useCallback(async () => {
    setIsLoading(true);
    setUsersError(null);
    try {
      const list = await inventoryApi.getUsers();
      setUsers(list);
    } catch (err: any) {
      const msg = err.message || 'Failed to load users';
      setUsersError(msg);
      showToast(msg, 'error');
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  // Sync edit fields whenever the managing user changes
  useEffect(() => {
    if (managingUser) {
      setEditName(managingUser.name);
      setEditPassword('');
      setEditPoAccess(managingUser.hasPoAccess ?? false);
      setEditImsAccess(managingUser.hasImsAccess ?? true);
    }
  }, [managingUser]);

  // ── Helpers ──────────────────────────────────────────────────
  const toggleProjectAssignment = (projectId: string) => {
    setProjectAssignments((prev) => {
      const exists = prev.find((a) => a.projectId === projectId);
      return exists
        ? prev.filter((a) => a.projectId !== projectId)
        : [...prev, { projectId, role: 'VIEWER' }];
    });
  };

  const updateAssignmentRole = (projectId: string, role: ProjectRole) => {
    setProjectAssignments((prev) =>
      prev.map((a) => (a.projectId === projectId ? { ...a, role } : a))
    );
  };

  const resetAddUserForm = () => {
    setNewUserName('');
    setNewUserEmail('');
    setNewUserPassword('');
    setNewUserIsAdmin(false);
    setNewUserHasPoAccess(false);
    setNewUserHasImsAccess(true);
    setProjectAssignments([]);
    setAdminPasswordConfirm('');
    setAddUserError(null);
    setAddFieldErrors({});
  };

  // ── Handlers ─────────────────────────────────────────────────
  const _handleToggleGlobalFlag = async (
    userItem: User,
    field: 'hasPoAccess' | 'hasImsAccess' | 'isAdmin'
  ) => {
    if (!isSystemAdmin) return;
    try {
      const updated = await inventoryApi.updateUser(userItem.id, { [field]: !userItem[field] });
      setUsers((prev) => prev.map((u) => (u.id === userItem.id ? updated : u)));
      showToast(`Updated ${field} for ${userItem.name}`, 'info');
    } catch (err: any) {
      showToast(err.message || 'Failed to update permission', 'error');
    }
  };

  const handleSaveAccount = async (userItem: User) => {
    if (!editName.trim()) {
      showToast('Name cannot be empty', 'warning');
      return;
    }
    setIsSavingAccount(true);
    try {
      const payload: Record<string, unknown> = {
        name: editName.trim(),
        hasPoAccess: userItem.isAdmin ? true : editPoAccess,
        hasImsAccess: userItem.isAdmin ? true : editImsAccess,
      };
      if (editPassword.trim()) payload.password = editPassword.trim();

      const updated = await inventoryApi.updateUser(userItem.id, payload);
      setUsers((prev) => prev.map((u) => (u.id === userItem.id ? updated : u)));
      setManagingUser((prev) => prev ? { ...prev, ...updated } : prev);
      setEditPassword('');
      showToast('Account updated', 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to update account', 'error');
    } finally {
      setIsSavingAccount(false);
    }
  };

  const handleAssignToProject = async (userItem: User) => {
    if (!assignProjectId) return;
    setIsAssigning(true);
    try {
      await inventoryApi.addOrUpdateMember(assignProjectId, userItem.id, assignRole);
      const proj = projects.find((p) => p.id === assignProjectId);
      showToast(`Assigned ${userItem.name} to ${proj?.name ?? assignProjectId}`, 'success');
      setAssignProjectId('');
      setAssignRole('EDITOR');
      // Refresh the list and re-sync the managingUser so the dialog reflects the new assignment
      const updated = await inventoryApi.getUsers();
      setUsers(updated);
      const freshUser = updated.find(u => u.id === userItem.id);
      if (freshUser) setManagingUser(freshUser);
      await refreshProjects();
    } catch (err: any) {
      showToast(err.message || 'Failed to assign project', 'error');
    } finally {
      setIsAssigning(false);
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingRef.current) return;
    setAddUserError(null);
    setAddFieldErrors({});

    if (!newUserName.trim() || !newUserEmail.trim() || !newUserPassword.trim()) {
      const msg = 'Name, email, and password are required.';
      setAddUserError(msg);
      setAddFieldErrors({
        name: !newUserName.trim() ? 'Name is required.' : undefined,
        email: !newUserEmail.trim() ? 'Email is required.' : undefined,
        password: !newUserPassword.trim() ? 'Password is required.' : undefined,
      });
      return;
    }
    if (newUserIsAdmin && !adminPasswordConfirm) {
      const msg = 'Confirm your admin password to grant administrator access.';
      setAddUserError(msg);
      setAddFieldErrors({ adminPassword: msg });
      return;
    }
    creatingRef.current = true;
    setIsCreatingUser(true);
    try {
      await inventoryApi.createUser({
        name: newUserName.trim(),
        email: newUserEmail.toLowerCase().trim(),
        password: newUserPassword,
        isAdmin: newUserIsAdmin,
        hasPoAccess: newUserIsAdmin ? true : newUserHasPoAccess,
        hasImsAccess: newUserIsAdmin ? true : newUserHasImsAccess,
        projectAssignments: projectAssignments.length > 0 ? projectAssignments : undefined,
        adminPassword: newUserIsAdmin ? adminPasswordConfirm : undefined,
      });
      showToast(`User '${newUserName}' created`, 'success');
      setIsAddUserOpen(false);
      resetAddUserForm();
      await loadUsers();
      await refreshProjects();
    } catch (err: any) {
      const msg = err.message || 'Failed to create user';
      const lower = msg.toLowerCase();
      setAddUserError(msg);
      setAddFieldErrors({
        name: lower.includes('name') ? msg : undefined,
        email: lower.includes('email') ? msg : undefined,
        password: lower.includes('password') && !lower.includes('admin') ? msg : undefined,
        adminPassword: lower.includes('admin') ? msg : undefined,
      });
    } finally {
      creatingRef.current = false;
      setIsCreatingUser(false);
    }
  };

  const handleRemoveFromProject = async (userItem: User, projectId: string) => {
    try {
      await inventoryApi.removeMember(projectId, userItem.id);
      showToast(`Removed from project`, 'info');
      // Optimistically remove the membership from the dialog immediately
      setManagingUser((prev) =>
        prev ? { ...prev, memberships: prev.memberships?.filter((m) => m.projectId !== projectId) ?? [] } : prev
      );
      // Re-sync the main users list in the background
      const updated = await inventoryApi.getUsers();
      setUsers(updated);
      await refreshProjects();
    } catch (err: any) {
      showToast(err.message || 'Failed to remove from project', 'error');
    }
  };

  const handleUpdateProjectRole = async (userItem: User, projectId: string, newRole: ProjectRole) => {
    try {
      await inventoryApi.addOrUpdateMember(projectId, userItem.id, newRole);
      showToast(`Role updated`, 'success');
      // Optimistically update the role in the dialog immediately
      setManagingUser((prev) =>
        prev
          ? {
            ...prev,
            memberships: prev.memberships?.map((m) =>
              m.projectId === projectId ? { ...m, role: newRole } : m
            ) ?? [],
          }
          : prev
      );
      // Re-sync the main users list in the background
      const updated = await inventoryApi.getUsers();
      setUsers(updated);
      await refreshProjects();
    } catch (err: any) {
      showToast(err.message || 'Failed to update role', 'error');
    }
  };


  // ── Filter ────────────────────────────────────────────────────
  const filteredUsers = users.filter((u) => {
    const matchSearch = u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchSearch) return false;
    if (isTL && projectFilter === 'MY_TEAM' && !u.memberships?.some((m) => tlProjectIds.includes(m.projectId))) return false;
    if (roleFilter === 'ADMIN' && !u.isAdmin) return false;
    if (roleFilter === 'TL' && !u.memberships?.some((m) => m.role === 'TL')) return false;
    if (roleFilter === 'EDITOR' && !u.memberships?.some((m) => m.role === 'EDITOR')) return false;
    if (roleFilter === 'VIEWER' && u.memberships?.some((m) => m.role === 'TL' || m.role === 'EDITOR')) return false;
    if (projectFilter !== 'ALL' && projectFilter !== 'MY_TEAM' && !u.memberships?.some((m) => m.projectId === projectFilter)) return false;
    return true;
  });

  const assignableProjects = isTL ? tlProjects : projects;

  return (
    <div className="space-y-4 pb-10">

      {/* ── Page Header ────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-base font-semibold text-foreground">User Management</h1>
          <p className="text-xs text-muted-foreground mt-0.5">Manage access, roles, and project assignments</p>
        </div>

        {isSystemAdmin && (
          <Button
            size="sm"
            onClick={() => { resetAddUserForm(); setIsAddUserOpen(true); }}
            className="gap-1.5"
          >
            <Plus className="size-3.5" />
            Add User
          </Button>
        )}
      </div>

      {/* ── Filters ────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
          <Input
            placeholder="Search name or email…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-8 h-8 w-56 text-xs"
          />
        </div>

        <Select value={roleFilter} onValueChange={setRoleFilter}>
          <SelectTrigger className="h-8 w-32 text-xs">
            <SelectValue placeholder="All Roles" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Roles</SelectItem>
            <SelectItem value="ADMIN">Admin</SelectItem>
            <SelectItem value="TL">Team Leader</SelectItem>
            <SelectItem value="EDITOR">Editor</SelectItem>
            <SelectItem value="VIEWER">Viewer</SelectItem>
          </SelectContent>
        </Select>

        <Select value={projectFilter} onValueChange={setProjectFilter}>
          <SelectTrigger className="h-8 w-36 text-xs">
            <SelectValue placeholder="All Projects" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Projects</SelectItem>
            {isTL && <SelectItem value="MY_TEAM">My Teams</SelectItem>}
            {projects.map((p) => (
              <SelectItem key={p.id} value={p.id}>{p.name} ({p.code})</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* ── User Table ─────────────────────────────────────── */}
      {usersError && (
        <ErrorState message={usersError} onRetry={loadUsers} />
      )}

      <div className="rounded-lg border border-border bg-card overflow-hidden">
        {isLoading ? (
          <LoadingState message="Loading users..." />
        ) : filteredUsers.length === 0 ? (
          <EmptyState
            icon={<Users className="size-5" />}
            title="No users found"
            description={
              searchQuery || roleFilter !== 'ALL' || projectFilter !== 'ALL'
                ? 'Try clearing your search or role/project filters.'
                : 'No user accounts exist yet.'
            }
            actionLabel={
              searchQuery || roleFilter !== 'ALL' || projectFilter !== 'ALL'
                ? 'Reset filters'
                : isSystemAdmin
                  ? 'Add User'
                  : undefined
            }
            onAction={
              searchQuery || roleFilter !== 'ALL' || projectFilter !== 'ALL'
                ? () => {
                    setSearchQuery('');
                    setRoleFilter('ALL');
                    setProjectFilter('ALL');
                  }
                : isSystemAdmin
                  ? () => {
                      resetAddUserForm();
                      setIsAddUserOpen(true);
                    }
                  : undefined
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide px-4">User</TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide px-4">Module Access</TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide px-4">Projects</TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide px-4 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredUsers.map((u) => {
                const memberships = u.memberships || [];
                return (
                  <TableRow key={u.id}>

                    {/* User */}
                    <TableCell className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="size-8 rounded-full bg-muted flex items-center justify-center text-xs font-semibold text-muted-foreground flex-shrink-0 border border-border">
                          {u.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="text-sm font-medium text-foreground flex items-center gap-1.5">
                            {u.name}
                            {currentUser?.id === u.id && (
                              <Badge variant="secondary" className="text-[10px] h-4 px-1">You</Badge>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground font-mono">{u.email}</div>
                        </div>
                      </div>
                    </TableCell>

                    {/* Module Access — read-only badges */}
                    <TableCell className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <Badge variant={u.hasPoAccess ? 'info' : 'secondary'} className="text-[10px]">
                          PO
                        </Badge>
                        <Badge variant={u.hasImsAccess ? 'info' : 'secondary'} className="text-[10px]">
                          IMS
                        </Badge>
                      </div>
                    </TableCell>

                    {/* Project Memberships — read-only chips */}
                    <TableCell className="px-4 py-3">
                      {memberships.length === 0 ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {memberships.map((m) => (
                            <Badge key={m.projectId} variant="secondary" className="text-[10px] font-mono">
                              {m.project?.code ?? '—'}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </TableCell>

                    {/* Actions */}
                    <TableCell className="px-4 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => {
                          setManagingUser(u);
                          setAssignProjectId('');
                          setAssignRole('EDITOR');
                        }}
                        className="text-muted-foreground hover:text-foreground gap-1"
                      >
                        <FolderOpen className="size-3" />
                        Manage
                      </Button>
                    </TableCell>

                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {/* ── Edit User Dialog ─────────────────────────── */}
      <Dialog open={!!managingUser} onOpenChange={(open) => { if (!open) { setManagingUser(null); setAssignProjectId(''); } }}>
        <DialogContent maxWidth="md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">Edit User</DialogTitle>
          </DialogHeader>

          {managingUser && (() => {
            const memberships = managingUser.memberships || [];
            const availableProjects = (isTL ? tlProjects : projects).filter(
              (p) => !memberships.some((m) => m.projectId === p.id)
            );

            return (
              <div className="space-y-5 pt-1">

                {/* User identity strip */}
                <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/40 border border-border">
                  <div className="size-8 rounded-full bg-background border border-border flex items-center justify-center text-xs font-semibold text-muted-foreground flex-shrink-0">
                    {managingUser.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-xs font-medium text-foreground">{managingUser.name}</p>
                    <p className="text-[11px] text-muted-foreground font-mono">{managingUser.email}</p>
                  </div>
                  <div className="ml-auto">
                    <Badge variant="secondary" className="text-[10px]">
                      {memberships.length} project{memberships.length !== 1 ? 's' : ''}
                    </Badge>
                  </div>
                </div>

                {/* ── Account Section ── */}
                {isSystemAdmin && (
                  <div className="space-y-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Account</p>

                    <div className="rounded-lg border border-border overflow-hidden">

                      {/* Name */}
                      <div className="flex items-center gap-3 px-3 py-2.5">
                        <Label className="text-xs text-muted-foreground w-20 flex-shrink-0">Name</Label>
                        <Input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Full name"
                          className="h-7 text-xs border-0 shadow-none focus-visible:ring-0 p-0 bg-transparent"
                        />
                      </div>

                      <Separator />

                      {/* New Password */}
                      <div className="flex items-center gap-3 px-3 py-2.5">
                        <Label className="text-xs text-muted-foreground w-20 flex-shrink-0">Password</Label>
                        <Input
                          type="password"
                          value={editPassword}
                          onChange={(e) => setEditPassword(e.target.value)}
                          placeholder="New password (leave blank to keep)"
                          className="h-7 text-xs border-0 shadow-none focus-visible:ring-0 p-0 bg-transparent"
                        />
                      </div>

                      <Separator />

                      {/* Module Access */}
                      <div className="flex items-center gap-3 px-3 py-2.5">
                        <Label className="text-xs text-muted-foreground w-20 flex-shrink-0">Modules</Label>
                        <div className="flex items-center gap-4">
                          <label className="flex items-center gap-1.5 cursor-pointer select-none">
                            <Switch
                              size="sm"
                              checked={managingUser.isAdmin ? true : editPoAccess}
                              disabled={managingUser.isAdmin}
                              onCheckedChange={(c) => setEditPoAccess(c)}
                            />
                            <span className="text-xs text-foreground">PO Builder</span>
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer select-none">
                            <Switch
                              size="sm"
                              checked={managingUser.isAdmin ? true : editImsAccess}
                              disabled={managingUser.isAdmin}
                              onCheckedChange={(c) => setEditImsAccess(c)}
                            />
                            <span className="text-xs text-foreground">Inventory</span>
                          </label>
                        </div>
                      </div>

                    </div>

                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleSaveAccount(managingUser)}
                        isLoading={isSavingAccount}
                        className="h-7 text-xs"
                      >
                        Save Changes
                      </Button>
                    </div>

                    <Separator />
                  </div>
                )}

                {/* ── Current Assignments ── */}
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Current assignments</p>
                  {memberships.length === 0 ? (
                    <div className="flex items-center justify-center py-5 rounded-lg border border-dashed border-border text-muted-foreground">
                      <span className="text-xs">No projects assigned yet</span>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-border overflow-hidden">
                      {memberships.map((m, idx) => {
                        const isTLProject = tlProjectIds.includes(m.projectId);
                        const canManage = isSystemAdmin || isTLProject;
                        return (
                          <React.Fragment key={m.projectId}>
                            {idx > 0 && <Separator />}
                            <div className="flex items-center gap-3 px-3 py-2.5">
                              {/* Project info */}
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-medium text-foreground truncate">
                                  {m.project?.name ?? m.projectId}
                                </p>
                                <p className="text-[10px] font-mono text-muted-foreground">{m.project?.code ?? ''}</p>
                              </div>

                              {/* Role pill buttons */}
                              {canManage ? (
                                <div className="flex gap-1">
                                  {(['VIEWER', 'EDITOR', 'TL'] as ProjectRole[]).map((role) => (
                                    <button
                                      key={role}
                                      type="button"
                                      onClick={() => handleUpdateProjectRole(managingUser, m.projectId, role)}
                                      className={`text-[10px] font-medium px-2 py-1 rounded-md border transition-colors ${m.role === role
                                        ? 'bg-foreground text-background border-foreground'
                                        : 'bg-background text-muted-foreground border-border hover:bg-muted'
                                        }`}
                                    >
                                      {role === 'TL' ? 'TL' : role === 'EDITOR' ? 'Editor' : 'Viewer'}
                                    </button>
                                  ))}
                                </div>
                              ) : (
                                <Badge variant={m.role === 'TL' ? 'purple' : m.role === 'EDITOR' ? 'info' : 'secondary'} className="text-[10px]">
                                  {m.role === 'TL' ? 'Team Leader' : m.role}
                                </Badge>
                              )}

                              {/* Remove button */}
                              {canManage && (
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  onClick={() => handleRemoveFromProject(managingUser, m.projectId)}
                                  className="text-muted-foreground hover:text-destructive flex-shrink-0"
                                  title="Remove from project"
                                >
                                  <X className="size-3" />
                                </Button>
                              )}
                            </div>
                          </React.Fragment>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* ── Add to a New Project ── */}
                {availableProjects.length > 0 && (
                  <div className="space-y-3">
                    <Separator />
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Add to a project</p>

                    {/* Project card list */}
                    <div className="rounded-lg border border-border overflow-hidden max-h-44 overflow-y-auto">
                      {availableProjects.map((p, idx) => {
                        const isSelected = assignProjectId === p.id;
                        return (
                          <React.Fragment key={p.id}>
                            {idx > 0 && <Separator />}
                            <button
                              type="button"
                              onClick={() => setAssignProjectId(p.id)}
                              className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors ${isSelected ? 'bg-muted' : 'hover:bg-muted/50'
                                }`}
                            >
                              <div className={`size-4 rounded-full border-2 flex-shrink-0 transition-colors ${isSelected ? 'border-foreground bg-foreground' : 'border-border bg-background'
                                }`}>
                                {isSelected && (
                                  <div className="size-full flex items-center justify-center">
                                    <div className="size-1.5 rounded-full bg-background" />
                                  </div>
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-medium text-foreground truncate">{p.name}</p>
                              </div>
                              <span className="text-[10px] font-mono text-muted-foreground flex-shrink-0">{p.code}</span>
                            </button>
                          </React.Fragment>
                        );
                      })}
                    </div>

                    {/* Role selector */}
                    {assignProjectId && (
                      <div className="space-y-2 animate-in fade-in slide-in-from-top-1 duration-150">
                        <Label className="text-xs font-medium text-muted-foreground">Role</Label>
                        <div className="grid grid-cols-3 gap-1.5">
                          {([
                            { value: 'VIEWER', label: 'Viewer', desc: 'Read-only' },
                            { value: 'EDITOR', label: 'Editor', desc: 'Can edit' },
                            { value: 'TL', label: 'Team Leader', desc: '1 per project' },
                          ] as const).map(({ value, label, desc }) => (
                            <button
                              key={value}
                              type="button"
                              onClick={() => setAssignRole(value)}
                              className={`flex flex-col items-start px-3 py-2 rounded-lg border text-left transition-colors ${assignRole === value
                                ? 'bg-foreground text-background border-foreground'
                                : 'bg-background text-foreground border-border hover:bg-muted'
                                }`}
                            >
                              <span className="text-[11px] font-semibold leading-tight">{label}</span>
                              <span className={`text-[10px] leading-tight mt-0.5 ${assignRole === value ? 'text-background/60' : 'text-muted-foreground'
                                }`}>{desc}</span>
                            </button>
                          ))}
                        </div>

                        {/* Summary */}
                        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/40 border border-border text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">{managingUser.name}</span>
                          <span>→</span>
                          <span className="font-medium text-foreground">{projects.find(p => p.id === assignProjectId)?.name}</span>
                          <span>as</span>
                          <Badge variant={assignRole === 'TL' ? 'purple' : assignRole === 'EDITOR' ? 'info' : 'secondary'} className="text-[10px]">
                            {assignRole === 'TL' ? 'Team Leader' : assignRole}
                          </Badge>
                        </div>
                      </div>
                    )}
                  </div>
                )}

              </div>
            );
          })()}

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setManagingUser(null)}>Close</Button>
            {assignProjectId && (
              <Button
                size="sm"
                onClick={() => managingUser && handleAssignToProject(managingUser)}
                isLoading={isAssigning}
              >
                Add to Project
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* ── Add User Dialog ────────────────────────────────── */}
      <Dialog
        open={isAddUserOpen}
        onOpenChange={(open) => { if (!open) { setIsAddUserOpen(false); resetAddUserForm(); } }}
      >
        <DialogContent maxWidth="2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sm">
              <UserIcon className="size-4 text-muted-foreground" />
              Add New User
            </DialogTitle>
            <p className="text-xs text-muted-foreground">Create a user account and optionally assign them to projects.</p>
          </DialogHeader>

          <form id="add-user-form" onSubmit={handleAddUser}>
            {addUserError && (
              <div role="alert" className="mb-4 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs font-medium">
                {addUserError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-1">

              {/* ── Left column: Identity & Access ── */}
              <div className="space-y-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Account</p>

                <div className="space-y-1.5">
                  <Label htmlFor="u-name" className="text-xs font-medium flex items-center gap-1.5">
                    <UserIcon className="size-3 text-muted-foreground" />
                    <span>Name <span className="text-destructive">*</span></span>
                  </Label>
                  <Input
                    id="u-name"
                    required
                    placeholder="Full name"
                    value={newUserName}
                    onChange={(e) => {
                      setNewUserName(e.target.value);
                      if (addFieldErrors.name) setAddFieldErrors((p) => ({ ...p, name: undefined }));
                    }}
                    className={`h-9 text-sm ${addFieldErrors.name ? 'border-destructive focus-visible:ring-destructive/20' : ''}`}
                  />
                  {addFieldErrors.name && <p className="text-[11px] text-destructive">{addFieldErrors.name}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="u-email" className="text-xs font-medium flex items-center gap-1.5">
                    <Mail className="size-3 text-muted-foreground" />
                    <span>Email <span className="text-destructive">*</span></span>
                  </Label>
                  <Input
                    id="u-email"
                    type="email"
                    required
                    placeholder="user@example.com"
                    value={newUserEmail}
                    onChange={(e) => {
                      setNewUserEmail(e.target.value);
                      if (addFieldErrors.email) setAddFieldErrors((p) => ({ ...p, email: undefined }));
                    }}
                    className={`h-9 text-sm ${addFieldErrors.email ? 'border-destructive focus-visible:ring-destructive/20' : ''}`}
                  />
                  {addFieldErrors.email && <p className="text-[11px] text-destructive">{addFieldErrors.email}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="u-pass" className="text-xs font-medium flex items-center gap-1.5">
                    <KeyRound className="size-3 text-muted-foreground" />
                    <span>Password <span className="text-destructive">*</span></span>
                  </Label>
                  <Input
                    id="u-pass"
                    type="password"
                    required
                    placeholder="••••••••"
                    value={newUserPassword}
                    onChange={(e) => {
                      setNewUserPassword(e.target.value);
                      if (addFieldErrors.password) setAddFieldErrors((p) => ({ ...p, password: undefined }));
                    }}
                    className={`h-9 text-sm ${addFieldErrors.password ? 'border-destructive focus-visible:ring-destructive/20' : ''}`}
                  />
                  {addFieldErrors.password && <p className="text-[11px] text-destructive">{addFieldErrors.password}</p>}
                </div>

                <Separator />

                <div className="space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Permissions</p>

                  {/* System Admin toggle */}
                  <div className="flex items-center justify-between py-2 px-3 rounded-lg border border-border bg-muted/30">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="size-4 text-muted-foreground" />
                      <div>
                        <p className="text-xs font-medium text-foreground">System Administrator</p>
                        <p className="text-[11px] text-muted-foreground">Full access to all modules</p>
                      </div>
                    </div>
                    <Switch
                      size="sm"
                      checked={newUserIsAdmin}
                      onCheckedChange={(checked) => {
                        setNewUserIsAdmin(checked);
                        if (checked) {
                          setNewUserHasPoAccess(true);
                          setNewUserHasImsAccess(true);
                        } else {
                          setNewUserHasPoAccess(false);
                          setAdminPasswordConfirm('');
                        }
                      }}
                    />
                  </div>

                  {/* Admin password confirm */}
                  {newUserIsAdmin && (
                    <div className="space-y-1.5 animate-in fade-in slide-in-from-top-1 duration-150">
                      <Label className="text-xs font-medium flex items-center gap-1.5 text-amber-700">
                        <Lock className="size-3" />Confirm your admin password
                      </Label>
                      <Input
                        type="password"
                        required
                        placeholder="Your current password"
                        value={adminPasswordConfirm}
                        onChange={(e) => setAdminPasswordConfirm(e.target.value)}
                        className="h-9 text-sm border-amber-200 bg-amber-50/50 focus-visible:ring-amber-400 dark:bg-amber-950/20 dark:border-amber-800"
                      />
                    </div>
                  )}

                  {/* Module access */}
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'u-po', label: 'PO Builder', value: newUserHasPoAccess, setter: setNewUserHasPoAccess },
                      { id: 'u-ims', label: 'Inventory', value: newUserHasImsAccess, setter: setNewUserHasImsAccess },
                    ].map(({ id, label, value, setter }) => (
                      <label
                        key={id}
                        htmlFor={id}
                        className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border cursor-pointer transition-colors select-none ${newUserIsAdmin ? 'opacity-50 pointer-events-none' : 'hover:bg-muted/50'
                          } border-border bg-background`}
                      >
                        <Checkbox
                          id={id}
                          checked={value}
                          disabled={newUserIsAdmin}
                          onCheckedChange={(c) => setter(Boolean(c))}
                        />
                        <span className="text-xs font-medium text-foreground">{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {/* ── Right column: Project Assignments ── */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Project Assignments
                  </p>
                  {projectAssignments.length > 0 && (
                    <Badge variant="info" className="text-[10px]">
                      {projectAssignments.length} selected
                    </Badge>
                  )}
                </div>

                <div className="space-y-1.5 max-h-72 overflow-y-auto rounded-lg border border-border">
                  {assignableProjects.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 gap-2 text-muted-foreground">
                      <FolderOpen className="size-5 opacity-40" />
                      <span className="text-xs">No projects available</span>
                    </div>
                  ) : (
                    assignableProjects.map((p, idx) => {
                      const assignment = projectAssignments.find((a) => a.projectId === p.id);
                      const isSelected = !!assignment;
                      return (
                        <React.Fragment key={p.id}>
                          {idx > 0 && <Separator />}
                          <div className={`transition-colors ${isSelected ? 'bg-muted/50' : ''}`}>
                            {/* Project toggle row */}
                            <label className="flex items-center gap-3 px-3 py-2.5 cursor-pointer">
                              <Checkbox
                                checked={isSelected}
                                onCheckedChange={() => toggleProjectAssignment(p.id)}
                              />
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-medium text-foreground truncate">{p.name}</p>
                                <p className="text-[10px] text-muted-foreground font-mono">{p.code}</p>
                              </div>
                            </label>

                            {/* Role selector */}
                            {isSelected && (
                              <div className="px-3 pb-2.5 animate-in fade-in slide-in-from-top-1 duration-150">
                                <div className="flex items-center gap-1">
                                  {(['VIEWER', 'EDITOR', 'TL'] as ProjectRole[]).map((role) => (
                                    <button
                                      key={role}
                                      type="button"
                                      onClick={() => updateAssignmentRole(p.id, role)}
                                      className={`text-[10px] font-medium px-2.5 py-1 rounded-md border transition-colors ${assignment?.role === role
                                        ? 'bg-foreground text-background border-foreground'
                                        : 'bg-background text-muted-foreground border-border hover:bg-muted'
                                        }`}
                                    >
                                      {role === 'TL' ? 'Team Leader' : role === 'EDITOR' ? 'Editor' : 'Viewer'}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </React.Fragment>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </form>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={() => { setIsAddUserOpen(false); resetAddUserForm(); }}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              type="submit"
              form="add-user-form"
              isLoading={isCreatingUser}
            >
              Create User
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
};

export default UsersPage;
