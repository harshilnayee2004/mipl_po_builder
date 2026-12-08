import React, { useState, useMemo } from 'react';
import {
  FolderOpen,
  Plus,
  Users,
  Package,
  ArrowRight,
  ShieldCheck,
  Crown,
  Eye,
  Edit3,
  Trash2,
  Search,
  Loader2,
  X,
  Layers,
  Boxes,
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { useAuth } from '../context/AuthContext';
import type { Project } from '../types/inventory';
import { inventoryApi } from '../services/inventoryApi';
import { useNavigate } from 'react-router-dom';

// shadcn UI Components
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface ProjectsPageProps {
  onOpenCreateProject: () => void;
  onOpenEditProject: (project: Project) => void;
  onOpenManageMembers: (project: Project) => void;
}

export const ProjectsPage: React.FC<ProjectsPageProps> = ({
  onOpenCreateProject,
  onOpenEditProject,
  onOpenManageMembers,
}) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const {
    projects,
    isLoadingProjects,
    getUserProjectRole,
    canEditProject,
    showToast,
    refreshProjects,
  } = useInventory();

  const [search, setSearch] = useState('');
  const [deleteConfirmProject, setDeleteConfirmProject] = useState<Project | null>(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  const filteredProjects = useMemo(() => {
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.code.toLowerCase().includes(search.toLowerCase()) ||
        (p.description && p.description.toLowerCase().includes(search.toLowerCase()))
    );
  }, [projects, search]);

  const totalProjectStats = useMemo(() => {
    const totalItems = projects.reduce(
      (sum, p) => sum + (p._count?.items ?? p.items?.length ?? 0),
      0
    );
    const totalMembers = projects.reduce(
      (sum, p) => sum + (p.members?.length ?? 0),
      0
    );
    return {
      totalProjects: projects.length,
      totalItems,
      totalMembers,
    };
  }, [projects]);

  const isDeleteMatch = Boolean(
    deleteConfirmProject &&
    (deleteConfirmInput.trim().toUpperCase() === deleteConfirmProject.code.toUpperCase() ||
      deleteConfirmInput.trim() === deleteConfirmProject.id)
  );

  const handleConfirmDeleteProject = async () => {
    if (!deleteConfirmProject || !isDeleteMatch) return;
    try {
      setIsDeleting(true);
      await inventoryApi.deleteProject(deleteConfirmProject.id);
      showToast(`Project '${deleteConfirmProject.name}' deleted`, 'info');
      setDeleteConfirmProject(null);
      setDeleteConfirmInput('');
      await refreshProjects();
    } catch (err: any) {
      showToast(err.message || 'Failed to delete project', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const getRoleBadge = (projectId: string) => {
    const role = getUserProjectRole(projectId);
    if (user?.isAdmin) {
      return (
        <Badge variant="warning" className="gap-1 text-[10px] h-5 font-medium">
          <ShieldCheck className="size-2.5" />
          <span>Admin</span>
        </Badge>
      );
    }
    if (role === 'TL') {
      return (
        <Badge variant="purple" className="gap-1 text-[10px] h-5 font-medium">
          <Crown className="size-2.5" />
          <span>Team Leader</span>
        </Badge>
      );
    }
    if (role === 'EDITOR') {
      return (
        <Badge variant="info" className="gap-1 text-[10px] h-5 font-medium">
          <Edit3 className="size-2.5" />
          <span>Editor</span>
        </Badge>
      );
    }
    return (
      <Badge variant="secondary" className="gap-1 text-[10px] h-5 font-medium">
        <Eye className="size-2.5" />
        <span>Viewer</span>
      </Badge>
    );
  };

  return (
    <div className="space-y-4 pb-10">

      {/* ── Page Header ─────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-semibold text-foreground">Projects</h1>
            {!isLoadingProjects && (
              <Badge variant="secondary" className="font-mono text-[10px] h-4 px-1.5 font-normal">
                {projects.length}
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage project scopes, inventory items, and member permissions
          </p>
        </div>

        {/* Action Button */}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={onOpenCreateProject}
            className="gap-1.5 text-xs h-8"
          >
            <Plus className="size-3.5" />
            <span>New Project</span>
          </Button>
        </div>
      </div>

      {/* ── Filter Bar & Metrics ─────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-muted/30 p-2.5 rounded-lg border border-border">
        {/* Search */}
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by project name, code or description…"
            className="pl-8 pr-8 h-8 text-xs bg-background"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3" />
            </button>
          )}
        </div>

        {/* Aggregate Stats */}
        <div className="flex items-center gap-3 text-[11px] text-muted-foreground px-1 self-end sm:self-center">
          <span className="flex items-center gap-1">
            <Boxes className="size-3 text-muted-foreground/70" />
            <strong className="text-foreground font-semibold">{totalProjectStats.totalProjects}</strong> projects
          </span>
          <span className="text-border">|</span>
          <span className="flex items-center gap-1">
            <Layers className="size-3 text-muted-foreground/70" />
            <strong className="text-foreground font-semibold">{totalProjectStats.totalItems}</strong> items
          </span>
          <span className="text-border">|</span>
          <span className="flex items-center gap-1">
            <Users className="size-3 text-muted-foreground/70" />
            <strong className="text-foreground font-semibold">{totalProjectStats.totalMembers}</strong> members
          </span>
        </div>
      </div>

      {/* ── Table Container ─────────────────────────────────────── */}
      <div className="rounded-lg border border-border bg-background overflow-hidden">
        {isLoadingProjects ? (
          <div className="flex flex-col items-center justify-center py-16 gap-2 text-muted-foreground">
            <Loader2 className="size-5 animate-spin text-primary" />
            <span className="text-xs">Loading projects…</span>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
            <div className="size-10 rounded-full bg-muted flex items-center justify-center">
              <FolderOpen className="size-5 opacity-50" />
            </div>
            <div className="text-center">
              <p className="text-xs font-medium text-foreground">
                {search ? `No projects matching "${search}"` : 'No projects found'}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {search
                  ? 'Try clearing your search query or typing different keywords'
                  : 'Create your first project to organize inventory and team members'}
              </p>
            </div>
            {!search && (
              <Button
                size="sm"
                onClick={onOpenCreateProject}
                className="gap-1.5 text-xs mt-1"
              >
                <Plus className="size-3.5" />
                Create Project
              </Button>
            )}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide px-4">
                  Project
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide px-4">
                  Your Role
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide px-4">
                  Stats
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide px-4 text-right">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredProjects.map((project) => {
                const canEdit = canEditProject(project.id);
                const itemCount = project._count?.items ?? project.items?.length ?? 0;
                const memberCount = project.members?.length ?? 0;

                return (
                  <TableRow key={project.id} className="group hover:bg-muted/40 transition-colors">

                    {/* Project Identity */}
                    <TableCell className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="size-8 rounded-lg bg-muted border border-border flex items-center justify-center flex-shrink-0 group-hover:border-primary/30 transition-colors">
                          <FolderOpen className="size-3.5 text-muted-foreground group-hover:text-primary transition-colors" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-foreground group-hover:text-primary transition-colors truncate max-w-xs">
                              {project.name}
                            </span>
                            <Badge variant="outline" className="font-mono text-[10px] h-4 px-1.5 font-normal">
                              {project.code}
                            </Badge>
                          </div>
                          {project.description ? (
                            <p className="text-[11px] text-muted-foreground truncate max-w-xs sm:max-w-md mt-0.5">
                              {project.description}
                            </p>
                          ) : (
                            <p className="text-[11px] text-muted-foreground/50 italic mt-0.5">
                              No description
                            </p>
                          )}
                        </div>
                      </div>
                    </TableCell>

                    {/* Role */}
                    <TableCell className="px-4 py-3">
                      {getRoleBadge(project.id)}
                    </TableCell>

                    {/* Stats */}
                    <TableCell className="px-4 py-3">
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Package className="size-3 text-muted-foreground/70" />
                          <strong className="text-foreground font-semibold">{itemCount}</strong> items
                        </span>
                        <span className="flex items-center gap-1">
                          <Users className="size-3 text-muted-foreground/70" />
                          <strong className="text-foreground font-semibold">{memberCount}</strong> members
                        </span>
                      </div>
                    </TableCell>

                    {/* Actions */}
                    <TableCell className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => navigate(`/projects/${project.id}/items`)}
                          className="gap-1 text-xs text-muted-foreground hover:text-foreground h-7"
                        >
                          <span>Items</span>
                          <ArrowRight className="size-3" />
                        </Button>

                        {canEdit && (
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => onOpenEditProject(project)}
                            title="Edit project details"
                            className="text-muted-foreground hover:text-foreground"
                          >
                            <Edit3 className="size-3.5" />
                          </Button>
                        )}

                        {canEdit && (
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => onOpenManageMembers(project)}
                            title="Manage members"
                            className="text-muted-foreground hover:text-foreground"
                          >
                            <Users className="size-3.5" />
                          </Button>
                        )}

                        {canEdit && (
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => {
                              setDeleteConfirmProject(project);
                              setDeleteConfirmInput('');
                            }}
                            title="Delete project"
                            className="text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>

                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {/* ── Footer Info ─────────────────────────────────────────── */}
      {!isLoadingProjects && filteredProjects.length > 0 && (
        <p className="text-xs text-muted-foreground px-0.5">
          Showing {filteredProjects.length} project{filteredProjects.length !== 1 ? 's' : ''}
          {search && ` matching "${search}"`}
        </p>
      )}

      {/* ── Delete Confirmation Alert Dialog ────────────────────── */}
      <AlertDialog
        open={!!deleteConfirmProject}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteConfirmProject(null);
            setDeleteConfirmInput('');
          }
        }}
      >
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive rounded-full">
              <Trash2 className="size-5" />
            </AlertDialogMedia>
            <AlertDialogTitle>Delete Project?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to permanently delete project{' '}
              <span className="font-semibold text-foreground">{deleteConfirmProject?.name}</span>? This action cannot be undone and will delete all associated items and data.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="rounded-lg bg-muted/50 p-3 border border-border space-y-2">
            <p className="text-xs text-foreground font-medium">
              Please type <span className="font-mono font-bold text-destructive bg-destructive/10 px-1.5 py-0.5 rounded select-all">{deleteConfirmProject?.code}</span> to confirm:
            </p>
            <Input
              value={deleteConfirmInput}
              onChange={(e) => setDeleteConfirmInput(e.target.value)}
              placeholder={`Enter "${deleteConfirmProject?.code}"`}
              className="h-8 text-xs font-mono bg-background"
              disabled={isDeleting}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter' && isDeleteMatch && !isDeleting) {
                  e.preventDefault();
                  handleConfirmDeleteProject();
                }
              }}
            />
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={!isDeleteMatch || isDeleting}
              onClick={handleConfirmDeleteProject}
            >
              {isDeleting ? 'Deleting...' : 'Delete Project'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
};



