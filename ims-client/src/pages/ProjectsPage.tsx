import React, { useState } from 'react';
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
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { useAuth } from '../context/AuthContext';
import type { Project } from '../types/inventory';
import { inventoryApi } from '../services/inventoryApi';
import { useNavigate } from 'react-router-dom';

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

  const filteredProjects = projects.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.code.toLowerCase().includes(search.toLowerCase()) ||
      (p.description && p.description.toLowerCase().includes(search.toLowerCase()))
  );

  const handleDeleteProject = async (project: Project) => {
    if (!window.confirm(`Delete project '${project.name}' (${project.code})? This cannot be undone.`)) return;
    try {
      await inventoryApi.deleteProject(project.id);
      showToast(`Project '${project.name}' deleted`, 'info');
      await refreshProjects();
    } catch (err: any) {
      showToast(err.message || 'Failed to delete project', 'error');
    }
  };

  const getRoleBadge = (projectId: string) => {
    const role = getUserProjectRole(projectId);
    if (user?.isAdmin) return (
      <Badge variant="warning" className="gap-1 text-[10px]">
        <ShieldCheck className="size-3" />Admin
      </Badge>
    );
    if (role === 'TL') return (
      <Badge variant="purple" className="gap-1 text-[10px]">
        <Crown className="size-3" />Team Leader
      </Badge>
    );
    if (role === 'EDITOR') return (
      <Badge variant="info" className="gap-1 text-[10px]">
        <Edit3 className="size-3" />Editor
      </Badge>
    );
    return (
      <Badge variant="secondary" className="gap-1 text-[10px]">
        <Eye className="size-3" />Viewer
      </Badge>
    );
  };

  return (
    <div className="space-y-4 pb-10">

      {/* ── Header ─────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-base font-semibold text-foreground">Projects</h1>
          <p className="text-xs text-muted-foreground mt-0.5">Manage project inventory and team assignments</p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects…"
              className="pl-8 h-8 w-52 text-xs"
            />
          </div>
          <Button size="sm" onClick={onOpenCreateProject} className="gap-1.5">
            <Plus className="size-3.5" />
            New Project
          </Button>
        </div>
      </div>

      {/* ── Content ────────────────────────────────────────── */}
      <div className="rounded-lg border border-border bg-background overflow-hidden">
        {isLoadingProjects ? (
          <div className="flex flex-col items-center justify-center py-16 gap-2 text-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
            <span className="text-xs">Loading projects…</span>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
            <FolderOpen className="size-7 opacity-40" />
            <div className="text-center">
              <p className="text-xs font-medium text-foreground">
                {search ? `No projects matching "${search}"` : 'No projects yet'}
              </p>
              {!search && (
                <p className="text-xs text-muted-foreground mt-0.5">Create your first project to get started</p>
              )}
            </div>
            {!search && (
              <Button size="sm" onClick={onOpenCreateProject} className="gap-1.5 mt-1">
                <Plus className="size-3.5" />
                Create Project
              </Button>
            )}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide px-4">Project</TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide px-4">Your Role</TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide px-4">Stats</TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide px-4 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredProjects.map((project) => {
                const canEdit = canEditProject(project.id);
                const itemCount = project._count?.items ?? project.items?.length ?? 0;
                const memberCount = project.members?.length ?? 0;

                return (
                  <TableRow key={project.id}>

                    {/* Project identity */}
                    <TableCell className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="size-8 rounded-lg bg-muted border border-border flex items-center justify-center flex-shrink-0">
                          <FolderOpen className="size-3.5 text-muted-foreground" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-foreground">{project.name}</span>
                            <Badge variant="outline" className="font-mono text-[10px] h-4 px-1.5">{project.code}</Badge>
                          </div>
                          {project.description ? (
                            <p className="text-xs text-muted-foreground truncate max-w-xs mt-0.5">{project.description}</p>
                          ) : (
                            <p className="text-xs text-muted-foreground/50 italic mt-0.5">No description</p>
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
                          <Package className="size-3.5" />
                          <strong className="text-foreground font-semibold">{itemCount}</strong> items
                        </span>
                        <span className="flex items-center gap-1">
                          <Users className="size-3.5" />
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
                          className="gap-1 text-muted-foreground hover:text-foreground"
                        >
                          View Items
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
                            onClick={() => handleDeleteProject(project)}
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

      {/* Footer count */}
      {!isLoadingProjects && filteredProjects.length > 0 && (
        <p className="text-xs text-muted-foreground px-0.5">
          {filteredProjects.length} project{filteredProjects.length !== 1 ? 's' : ''}
          {search && ` matching "${search}"`}
        </p>
      )}

    </div>
  );
};
