import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FolderOpen,
  Package,
  RefreshCw,
  Users,
  Plus,
  ArrowRight,
  Tag,
  FileText,
  FolderKanban,
  PackagePlus,
  FolderPlus,
} from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import { useAuth } from '../../context/AuthContext';
import type { Project, InventoryItem } from '../../types/inventory';
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandSeparator,
} from '../ui/command';
import { Badge } from '../ui/badge';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onOpen?: () => void;
  onOpenCreateProject?: () => void;
  onOpenAddItem?: (projectId?: string | null) => void;
  onOpenPOSync?: () => void;
  onOpenEditItem?: (item: InventoryItem) => void;
  onOpenEditProject?: (project: Project) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  onOpen,
  onOpenCreateProject,
  onOpenAddItem,
  onOpenPOSync,
  onOpenEditItem,
}) => {
  const { user } = useAuth();
  const { projects, items } = useInventory();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  // Global Keyboard shortcut listener (Ctrl+K or Cmd+K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        if (isOpen) {
          onClose();
        } else {
          setQuery('');
          onOpen?.();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, onOpen]);

  const userMemberships = user?.memberships || user?.projectMemberships || [];
  const isCanManageUsers = !!user?.isAdmin || userMemberships.some((m) => m.role === 'TL');

  // Filter Projects
  const filteredProjects = projects
    .filter((p) => {
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        (p.description && p.description.toLowerCase().includes(q))
      );
    })
    .slice(0, 5);

  // Filter Inventory Items
  const filteredItems = items
    .filter((item) => {
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        (item.partNumber && item.partNumber.toLowerCase().includes(q)) ||
        (item.description && item.description.toLowerCase().includes(q)) ||
        (item.sourceId && item.sourceId.toLowerCase().includes(q)) ||
        (item.project && item.project.code.toLowerCase().includes(q))
      );
    })
    .slice(0, 6);

  // Navigation Options
  const navigationItems = [
    {
      id: 'nav-projects',
      label: 'Projects Overview',
      subtitle: `${projects.length} active projects`,
      icon: FolderKanban,
      action: () => navigate('/projects'),
    },
    {
      id: 'nav-inventory',
      label: 'All Inventory Registry',
      subtitle: `${items.length} total items across projects`,
      icon: Package,
      action: () => navigate('/inventory'),
    },
    {
      id: 'nav-po-sync',
      label: 'PO Synchronization Import',
      subtitle: 'Import & sync items from PO Builder',
      icon: RefreshCw,
      action: () => navigate('/po-sync'),
    },
    ...(isCanManageUsers
      ? [
          {
            id: 'nav-users',
            label: 'User Management & Permissions',
            subtitle: 'Manage user access and project assignments',
            icon: Users,
            action: () => navigate('/users'),
          },
        ]
      : []),
  ].filter((item) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      item.label.toLowerCase().includes(q) ||
      item.subtitle.toLowerCase().includes(q)
    );
  });

  // Quick Actions
  const quickActions = [
    {
      id: 'act-new-project',
      label: 'Create New Project',
      icon: FolderPlus,
      action: () => {
        onOpenCreateProject?.();
      },
    },
    {
      id: 'act-add-item',
      label: 'Add Inventory Item',
      icon: PackagePlus,
      action: () => {
        onOpenAddItem?.(null);
      },
    },
    {
      id: 'act-po-sync',
      label: 'Import from PO Builder',
      icon: RefreshCw,
      action: () => {
        onOpenPOSync?.();
      },
    },
  ].filter((act) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return act.label.toLowerCase().includes(q);
  });

  return (
    <CommandDialog
      isOpen={isOpen}
      onClose={onClose}
      showCloseButton={false}
      className="sm:max-w-2xl md:max-w-3xl"
    >
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder="Search projects, items, part numbers, pages, or actions… (Ctrl+K)"
      />
      <CommandList className="max-h-[420px] p-2">
        <CommandEmpty className="py-8 text-center text-xs text-muted-foreground">
          No matching projects, items, or actions found for "{query}".
        </CommandEmpty>

        {/* ── Quick Actions (when search matches or empty query) ──────────────── */}
        {quickActions.length > 0 && (
          <CommandGroup heading="Quick Actions">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <CommandItem
                  key={act.id}
                  value={`action-${act.label}`}
                  onSelect={() => {
                    onClose();
                    act.action();
                  }}
                  className="flex items-center justify-between cursor-pointer py-2 px-2.5 rounded-lg"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="size-6 rounded-md bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                      <Icon className="size-3.5" />
                    </div>
                    <span className="text-xs font-medium text-foreground">{act.label}</span>
                  </div>
                  <Plus className="size-3 text-muted-foreground opacity-60" />
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}

        {quickActions.length > 0 && (filteredProjects.length > 0 || filteredItems.length > 0) && (
          <CommandSeparator className="my-1" />
        )}

        {/* ── Projects Group ────────────────────────────────────── */}
        {filteredProjects.length > 0 && (
          <CommandGroup heading="Projects">
            {filteredProjects.map((project) => {
              const itemCount = project._count?.items ?? project.items?.length ?? 0;
              return (
                <CommandItem
                  key={`project-${project.id}`}
                  value={`project ${project.name} ${project.code} ${project.description || ''}`}
                  onSelect={() => {
                    onClose();
                    navigate(`/projects/${project.id}/items`);
                  }}
                  className="flex items-center justify-between cursor-pointer py-2 px-2.5 rounded-lg"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="size-6 rounded-md bg-muted border border-border flex items-center justify-center flex-shrink-0">
                      <FolderOpen className="size-3.5 text-muted-foreground" />
                    </div>
                    <div className="min-w-0 truncate">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="text-xs font-semibold text-foreground truncate">
                          {project.name}
                        </span>
                        <Badge variant="outline" className="font-mono text-[9px] h-3.5 px-1 font-normal">
                          {project.code}
                        </Badge>
                      </div>
                      {project.description && (
                        <p className="text-[10px] text-muted-foreground truncate max-w-md md:max-w-lg">
                          {project.description}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                    <span className="text-[10px] text-muted-foreground font-medium">
                      {itemCount} item{itemCount !== 1 ? 's' : ''}
                    </span>
                    <ArrowRight className="size-3 text-muted-foreground opacity-50" />
                  </div>
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}

        {filteredProjects.length > 0 && filteredItems.length > 0 && (
          <CommandSeparator className="my-1" />
        )}

        {/* ── Inventory Items Group ────────────────────────────── */}
        {filteredItems.length > 0 && (
          <CommandGroup heading="Inventory Items">
            {filteredItems.map((item) => (
              <CommandItem
                key={`item-${item.id}`}
                value={`item ${item.name} ${item.partNumber || ''} ${item.description || ''} ${item.sourceId || ''}`}
                onSelect={() => {
                  onClose();
                  if (item.projectId) {
                    navigate(`/projects/${item.projectId}/items`);
                  } else {
                    navigate('/inventory');
                  }
                  if (onOpenEditItem) {
                    onOpenEditItem(item);
                  }
                }}
                className="flex items-center justify-between cursor-pointer py-2 px-2.5 rounded-lg"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="size-6 rounded-md bg-muted border border-border flex items-center justify-center flex-shrink-0">
                    <Package className="size-3.5 text-muted-foreground" />
                  </div>
                  <div className="min-w-0 truncate">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="text-xs font-semibold text-foreground truncate">
                        {item.name}
                      </span>
                      {item.partNumber && (
                        <Badge variant="outline" className="font-mono text-[9px] h-3.5 px-1 font-normal">
                          {item.partNumber}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5">
                      {item.project ? (
                        <span className="flex items-center gap-0.5 text-indigo-600 font-medium">
                          <Tag className="size-2.5" />
                          {item.project.code}
                        </span>
                      ) : (
                        <span>General Item</span>
                      )}
                      {item.sourceType === 'PO' && (
                        <span className="flex items-center gap-0.5 text-purple-600">
                          <FileText className="size-2.5" />
                          {item.sourceId || 'PO Sync'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                  <span className="text-[11px] font-bold text-foreground">
                    {Number(item.quantity).toLocaleString()}{' '}
                    <span className="text-[9px] text-muted-foreground font-normal uppercase">
                      {item.unit || 'pcs'}
                    </span>
                  </span>
                  <ArrowRight className="size-3 text-muted-foreground opacity-50" />
                </div>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {(filteredProjects.length > 0 || filteredItems.length > 0) && navigationItems.length > 0 && (
          <CommandSeparator className="my-1" />
        )}

        {/* ── Navigation Group ─────────────────────────────────── */}
        {navigationItems.length > 0 && (
          <CommandGroup heading="Navigation">
            {navigationItems.map((item) => {
              const Icon = item.icon;
              return (
                <CommandItem
                  key={item.id}
                  value={`navigate ${item.label} ${item.subtitle}`}
                  onSelect={() => {
                    onClose();
                    item.action();
                  }}
                  className="flex items-center justify-between cursor-pointer py-2 px-2.5 rounded-lg"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="size-6 rounded-md bg-muted flex items-center justify-center flex-shrink-0">
                      <Icon className="size-3.5 text-muted-foreground" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-foreground">{item.label}</p>
                      <p className="text-[10px] text-muted-foreground">{item.subtitle}</p>
                    </div>
                  </div>
                  <ArrowRight className="size-3 text-muted-foreground opacity-50" />
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}
      </CommandList>

      {/* Footer shortcut hints */}
      <div className="flex items-center justify-between px-3 py-2 border-t border-border bg-muted/20 text-[10px] text-muted-foreground select-none">
        <div className="flex items-center gap-2">
          <span>Navigate with <kbd className="px-1 py-0.5 rounded bg-muted border border-border font-mono text-[9px]">↑</kbd> <kbd className="px-1 py-0.5 rounded bg-muted border border-border font-mono text-[9px]">↓</kbd></span>
          <span>Select with <kbd className="px-1 py-0.5 rounded bg-muted border border-border font-mono text-[9px]">↵</kbd></span>
        </div>
        <div>
          <span>Close <kbd className="px-1 py-0.5 rounded bg-muted border border-border font-mono text-[9px]">Esc</kbd></span>
        </div>
      </div>
    </CommandDialog>
  );
};
