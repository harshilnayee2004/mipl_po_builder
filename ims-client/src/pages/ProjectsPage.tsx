import React, { useState } from 'react';
import { FolderKanban, Plus, Users, Package, ArrowRight, ShieldCheck, Eye, Trash2, Search, Loader2 } from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { useAuth } from '../context/AuthContext';
import type { Project } from '../types/inventory';
import { inventoryApi } from '../services/inventoryApi';
import { useNavigate } from 'react-router-dom';

// shadcn UI Components
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';

interface ProjectsPageProps {
  onOpenCreateProject: () => void;
  onOpenManageMembers: (project: Project) => void;
}

export const ProjectsPage: React.FC<ProjectsPageProps> = ({
  onOpenCreateProject,
  onOpenManageMembers,
}) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const {
    projects,
    isLoadingProjects,
    setSelectedProjectId,
    setActiveTab,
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
    if (!window.confirm(`Are you sure you want to delete project '${project.name}' (${project.code})?`)) {
      return;
    }

    try {
      await inventoryApi.deleteProject(project.id);
      showToast(`Project '${project.name}' deleted successfully`, 'info');
      await refreshProjects();
    } catch (err: any) {
      showToast(err.message || 'Failed to delete project', 'error');
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Top Action Bar Header Card */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-foreground flex items-center gap-2">
              <FolderKanban className="w-5 h-5 text-primary" />
              <span>Assigned Projects</span>
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5 font-medium">
              Manage project item requirements and team authorization levels.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search projects..."
                className="pl-9 h-9 text-xs"
              />
            </div>

            <Button
              onClick={onOpenCreateProject}
              size="sm"
              leftIcon={<Plus className="w-4 h-4" />}
            >
              New Project
            </Button>
          </div>
        </div>
      </Card>

      {/* Projects Grid */}
      {isLoadingProjects ? (
        <div className="p-12 text-center text-muted-foreground">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-primary" />
          <p className="text-xs font-medium">Loading project inventory databases...</p>
        </div>
      ) : filteredProjects.length === 0 ? (
        <Card className="p-12 text-center">
          <FolderKanban className="w-12 h-12 text-muted-foreground/40 mx-auto mb-3" />
          <h3 className="text-base font-bold text-foreground">No Projects Found</h3>
          <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1 mb-4">
            {search
              ? `No projects matching search '${search}'`
              : 'You do not have any assigned projects yet. System administrators or project editors can create and assign projects.'}
          </p>
          <Button
            onClick={onOpenCreateProject}
            size="sm"
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Create First Project
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredProjects.map((project) => {
            const role = getUserProjectRole(project.id);
            const canEdit = canEditProject(project.id);
            const itemCount = project._count?.items ?? project.items?.length ?? 0;
            const memberCount = project.members?.length ?? 0;

            return (
              <Card
                key={project.id}
                className="flex flex-col justify-between hover:border-border/80 shadow-2xs hover:shadow-sm transition-all group p-5"
              >
                <div>
                  {/* Card Top: Code + Role Badge */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <Badge variant="info" className="font-mono text-xs font-bold">
                      {project.code}
                    </Badge>

                    {role === 'EDITOR' || user?.isAdmin ? (
                      <Badge variant="success" className="text-[10px]">
                        <ShieldCheck className="w-3 h-3 mr-1" /> Editor
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="text-[10px]">
                        <Eye className="w-3 h-3 mr-1" /> Viewer
                      </Badge>
                    )}
                  </div>

                  {/* Title & Description */}
                  <h3 className="font-extrabold text-base text-foreground group-hover:text-primary transition-colors line-clamp-1">
                    {project.name}
                  </h3>

                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2 min-h-[2rem] font-medium">
                    {project.description || 'No detailed project description specified.'}
                  </p>
                </div>

                {/* Card Bottom: Stats & Actions */}
                <div className="mt-5 pt-4 border-t border-border space-y-3">
                  <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
                    <div className="flex items-center gap-1.5">
                      <Package className="w-4 h-4 text-primary" />
                      <span>
                        <strong className="text-foreground font-bold">{itemCount}</strong> items required
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-indigo-600" />
                      <span>
                        <strong className="text-foreground font-bold">{memberCount}</strong> members
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      onClick={() => {
                        navigate(`/projects/${project.id}/items`);
                      }}
                      variant="outline"
                      size="sm"
                      className="flex-1 text-xs text-primary border-primary/20 hover:bg-primary/5"
                      rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                    >
                      View Items
                    </Button>

                    {canEdit && (
                      <Button
                        onClick={() => onOpenManageMembers(project)}
                        variant="outline"
                        size="icon-sm"
                        title="Manage Project Members & Permissions"
                      >
                        <Users className="w-4 h-4 text-muted-foreground" />
                      </Button>
                    )}

                    {canEdit && (
                      <Button
                        onClick={() => handleDeleteProject(project)}
                        variant="outline"
                        size="icon-sm"
                        className="hover:bg-destructive/10 hover:text-destructive"
                        title="Delete Project"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                </div>

              </Card>
            );
          })}
        </div>
      )}

    </div>
  );
};
