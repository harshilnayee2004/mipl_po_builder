import React, { useState, useMemo } from 'react';
import {
  Package,
  Search,
  Plus,
  RefreshCw,
  Edit3,
  Trash2,
  FileText,
  Tag,
  Boxes,
  Layers,
  X,
  History,
  AlertTriangle,
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { useAuth } from '../context/AuthContext';
import type { InventoryItem } from '../types/inventory';
import { inventoryApi } from '../services/inventoryApi';
import { useNavigate } from 'react-router-dom';
import { ItemDetailModal } from '../components/modals/ItemDetailModal';
import { formatIndianNumber } from '../utils/formatters';

// shadcn UI Components
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { LoadingState, EmptyState, ErrorState } from '@/components/ui';
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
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

interface ItemsPageProps {
  onOpenAddItem: (defaultProjectId?: string | null) => void;
  onOpenEditItem: (item: InventoryItem) => void;
  onOpenPOSync: () => void;
}

export const ItemsPage: React.FC<ItemsPageProps> = ({
  onOpenAddItem,
  onOpenEditItem,
  onOpenPOSync,
}) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const {
    items,
    projects,
    selectedProjectId,
    isLoadingItems,
    itemsError,
    canEditProject,
    showToast,
    refreshItems,
  } = useInventory();

  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'MANUAL' | 'PO'>('ALL');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<InventoryItem | null>(null);
  const [detailItem, setDetailItem] = useState<InventoryItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const activeProject = projects.find((p) => p.id === selectedProjectId);
  const canEditCurrentScope =
    selectedProjectId === 'GENERAL' || selectedProjectId === 'ALL'
      ? user?.hasImsAccess || user?.isAdmin
      : canEditProject(selectedProjectId);

  // Filter items logic
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      // Project filter
      if (selectedProjectId === 'GENERAL') {
        if (item.projectId !== null) return false;
      } else if (selectedProjectId && selectedProjectId !== 'ALL') {
        if (item.projectId !== selectedProjectId) return false;
      }

      // Source filter
      if (sourceFilter !== 'ALL') {
        if (item.sourceType !== sourceFilter) return false;
      }

      // Low Stock filter
      if (lowStockOnly) {
        if (item.minQty === null || item.minQty === undefined) return false;
        if (Number(item.quantity) > Number(item.minQty)) return false;
      }

      // Search query
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchName = item.name.toLowerCase().includes(q);
        const matchPart = item.partNumber ? item.partNumber.toLowerCase().includes(q) : false;
        const matchDesc = item.description ? item.description.toLowerCase().includes(q) : false;
        return matchName || matchPart || matchDesc;
      }

      return true;
    });
  }, [items, selectedProjectId, sourceFilter, lowStockOnly, search]);

  // Statistics calculation for scope
  const stats = useMemo(() => {
    const scoped = items.filter((item) => {
      if (selectedProjectId === 'GENERAL') return item.projectId === null;
      if (selectedProjectId && selectedProjectId !== 'ALL') return item.projectId === selectedProjectId;
      return true;
    });

    const totalQty = scoped.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
    const poSyncedCount = scoped.filter((item) => item.sourceType === 'PO').length;
    const manualCount = scoped.filter((item) => item.sourceType !== 'PO').length;
    const lowStockCount = scoped.filter(
      (item) =>
        item.minQty !== null &&
        item.minQty !== undefined &&
        Number(item.quantity) <= Number(item.minQty)
    ).length;

    return {
      totalItems: scoped.length,
      totalQty,
      poSyncedCount,
      manualCount,
      lowStockCount,
    };
  }, [items, selectedProjectId]);

  const handleConfirmDeleteItem = async () => {
    if (!deleteConfirmItem) return;
    try {
      setIsDeleting(true);
      await inventoryApi.deleteItem(deleteConfirmItem.id);
      showToast(`Item '${deleteConfirmItem.name}' deleted successfully`, 'info');
      setDeleteConfirmItem(null);
      await refreshItems();
    } catch (err: any) {
      showToast(err.message || 'Failed to delete item', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-4 pb-10">

      {/* ── Page Header ─────────────────────────────────────────── */}
      {selectedProjectId !== 'ALL' && (
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <button
            type="button"
            onClick={() => navigate('/projects')}
            className="hover:text-foreground transition-colors cursor-pointer"
          >
            Projects
          </button>
          <span>/</span>
          <span className="font-medium text-foreground">
            {selectedProjectId === 'GENERAL'
              ? 'General Stock'
              : activeProject
                ? `${activeProject.name} (${activeProject.code})`
                : 'Project Items'}
          </span>
        </nav>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-semibold text-foreground">
              {selectedProjectId === 'GENERAL'
                ? 'General Inventory Items'
                : activeProject
                  ? `Items: ${activeProject.name}`
                  : 'All Inventory Items'}
            </h1>
            {activeProject && (
              <Badge variant="outline" className="font-mono text-[10px] h-4 px-1.5">
                {activeProject.code}
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Track requirements, manual stock items, and synchronized PO inventory
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <Button
            onClick={onOpenPOSync}
            variant="outline"
            size="sm"
            className="gap-1.5 text-xs h-8"
            title="Deprecated — use Receive Goods on finalised POs in PO Builder"
          >
            <RefreshCw className="size-3.5 text-indigo-500" />
            <span>PO Sync</span>
            <Badge variant="warning" className="text-[9px] h-4 px-1">Deprecated</Badge>
          </Button>

          {canEditCurrentScope && (
            <Button
              onClick={() =>
                onOpenAddItem(
                  selectedProjectId === 'ALL' || selectedProjectId === 'GENERAL'
                    ? null
                    : selectedProjectId
                )
              }
              size="sm"
              className="gap-1.5 text-xs h-8"
            >
              <Plus className="size-3.5" />
              <span>Add Item</span>
            </Button>
          )}
        </div>
      </div>

      {/* ── Filter Bar & Stats ──────────────────────────────────── */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-muted/30 p-2.5 rounded-lg border border-border">
        {/* Search & Select Controls */}
        <div className="flex flex-wrap items-center gap-2 flex-1">
          {/* Search bar */}
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
            <Input
              type="text"
              aria-label="Search inventory items"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items, part #, desc…"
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

          {/* Project View Scope */}
          <div className="w-[200px] sm:w-[220px]">
            <Select
              aria-label="Filter by Project"
              value={selectedProjectId || 'ALL'}
              onValueChange={(val) => {
                if (val === 'ALL') {
                  navigate('/inventory');
                } else {
                  navigate(`/projects/${val}/items`);
                }
              }}
              placeholder="Filter by Project"
              className="h-8 text-xs bg-background"
              options={[
                { value: 'ALL', label: 'All Projects & General' },
                { value: 'GENERAL', label: 'General Inventory Only' },
                ...projects.map((p) => ({
                  value: p.id,
                  label: `${p.name} (${p.code})`,
                })),
              ]}
            />
          </div>

          {/* Source Filter */}
          <div className="w-[130px]">
            <Select
              aria-label="Filter by Source"
              value={sourceFilter}
              onValueChange={(val) => setSourceFilter(val as 'ALL' | 'MANUAL' | 'PO')}
              placeholder="All Sources"
              className="h-8 text-xs bg-background"
              options={[
                { value: 'ALL', label: 'All Sources' },
                { value: 'MANUAL', label: 'Manual Items' },
                { value: 'PO', label: 'PO Synced' },
              ]}
            />
          </div>

          {/* Low Stock Filter Toggle */}
          <Button
            type="button"
            variant={lowStockOnly ? 'default' : 'outline'}
            size="sm"
            onClick={() => setLowStockOnly((prev) => !prev)}
            className={`h-8 text-xs gap-1.5 ${
              lowStockOnly
                ? 'bg-amber-600 hover:bg-amber-700 text-white border-amber-600'
                : stats.lowStockCount > 0
                  ? 'border-amber-300 bg-amber-50/70 text-amber-800 hover:bg-amber-100'
                  : ''
            }`}
          >
            <AlertTriangle className="size-3.5" />
            <span>Low Stock</span>
            <span
              className={`px-1.5 py-0.2 text-[10px] rounded-full font-mono ${
                lowStockOnly ? 'bg-amber-800 text-white' : 'bg-amber-200/70 text-amber-900'
              }`}
            >
              {stats.lowStockCount}
            </span>
          </Button>
        </div>

        {/* Quick Scope Metric Pills */}
        <div className="flex items-center gap-3 text-[11px] text-slate-600 px-1 self-end md:self-center">
          <span className="flex items-center gap-1">
            <Boxes className="size-3 text-slate-500" />
            <strong className="text-foreground font-semibold">{stats.totalItems}</strong> items
          </span>
          <span className="text-border">|</span>
          <span className="flex items-center gap-1">
            <Layers className="size-3 text-slate-500" />
            <strong className="text-foreground font-semibold">{formatIndianNumber(stats.totalQty)}</strong> units
          </span>
        </div>
      </div>

      {/* ── Table Container ─────────────────────────────────────── */}
      {itemsError && (
        <ErrorState message={itemsError} onRetry={() => refreshItems()} />
      )}

      <div className="rounded-lg border border-border bg-card overflow-hidden">
        {isLoadingItems ? (
          <LoadingState message="Loading inventory items..." />
        ) : filteredItems.length === 0 ? (
          <EmptyState
            icon={<Package className="size-5" />}
            title={
              search || sourceFilter !== 'ALL' || lowStockOnly
                ? 'No matching inventory items'
                : 'No inventory items registered in this view'
            }
            description={
              search || sourceFilter !== 'ALL' || lowStockOnly
                ? 'Try clearing your search query or adjusting filters.'
                : 'Add manual items or receive goods against finalised Purchase Orders.'
            }
            actionLabel={
              search || sourceFilter !== 'ALL' || lowStockOnly
                ? 'Reset filters'
                : canEditCurrentScope
                  ? 'Add First Item'
                  : undefined
            }
            onAction={
              search || sourceFilter !== 'ALL' || lowStockOnly
                ? () => {
                    setSearch('');
                    setSourceFilter('ALL');
                    setLowStockOnly(false);
                  }
                : canEditCurrentScope
                  ? () =>
                      onOpenAddItem(
                        selectedProjectId === 'ALL' || selectedProjectId === 'GENERAL'
                          ? null
                          : selectedProjectId
                      )
                  : undefined
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide px-4">
                  Item Details
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide px-4">
                  Part # / SKU
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide px-4 text-right">
                  Quantity
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide px-4">
                  Project
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide px-4">
                  Source
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide px-4">
                  Created By
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide px-4 text-right">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredItems.map((item) => {
                const itemCanEdit = canEditProject(item.projectId);

                return (
                  <TableRow
                    key={item.id}
                    onClick={() => setDetailItem(item)}
                    className="group hover:bg-muted/40 transition-colors cursor-pointer"
                  >

                    {/* Item Name & Description */}
                    <TableCell className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="size-8 rounded-lg bg-muted border border-border flex items-center justify-center flex-shrink-0">
                          <Package className="size-3.5 text-muted-foreground" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-foreground truncate max-w-xs group-hover:text-primary transition-colors">
                            {item.name}
                          </div>
                          {item.description ? (
                            <div className="text-[11px] text-muted-foreground truncate max-w-xs mt-0.5">
                              {item.description}
                            </div>
                          ) : (
                            <div className="text-[11px] text-muted-foreground/50 italic mt-0.5">
                              No description
                            </div>
                          )}
                        </div>
                      </div>
                    </TableCell>

                    {/* Part # / SKU */}
                    <TableCell className="px-4 py-3">
                      {item.partNumber ? (
                        <Badge variant="outline" className="font-mono text-[10px] h-4 px-1.5 font-normal">
                          {item.partNumber}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground/50 text-xs">—</span>
                      )}
                    </TableCell>

                    {/* Quantity & Unit */}
                    <TableCell className="px-4 py-3 text-right">
                      <div className="inline-flex items-baseline gap-1">
                        <span className="text-xs font-bold text-foreground">
                          {formatIndianNumber(Number(item.quantity))}
                        </span>
                        <span className="text-[10px] text-muted-foreground font-medium uppercase">
                          {item.unit || 'pcs'}
                        </span>
                      </div>
                      {item.minQty !== null &&
                        item.minQty !== undefined &&
                        Number(item.quantity) <= Number(item.minQty) && (
                          <div className="mt-1">
                            <Badge variant="warning" className="text-[9px] h-4 px-1.5 font-mono">
                              Low (Min {item.minQty})
                            </Badge>
                          </div>
                        )}
                    </TableCell>

                    {/* Project Scope */}
                    <TableCell className="px-4 py-3">
                      {item.project ? (
                        <Badge variant="info" className="gap-1 text-[10px] h-5">
                          <Tag className="size-2.5" />
                          <span className="font-mono font-medium">{item.project.code}</span>
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-[10px] h-5">
                          General
                        </Badge>
                      )}
                    </TableCell>

                    {/* Source */}
                    <TableCell className="px-4 py-3">
                      {item.sourceType === 'PO' ? (
                        <Badge variant="purple" className="gap-1 text-[10px] h-5">
                          <FileText className="size-2.5" />
                          <span className="font-mono">{item.sourceId || 'PO Sync'}</span>
                        </Badge>
                      ) : (
                        <span className="text-[11px] text-muted-foreground font-medium">
                          Manual
                        </span>
                      )}
                    </TableCell>

                    {/* Created By */}
                    <TableCell className="px-4 py-3">
                      <span className="text-[11px] text-muted-foreground truncate max-w-[120px] inline-block">
                        {item.createdBy || 'System'}
                      </span>
                    </TableCell>

                    {/* Actions */}
                    <TableCell className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          onClick={() => setDetailItem(item)}
                          variant="ghost"
                          size="icon-xs"
                          className="text-muted-foreground hover:text-foreground"
                          title="Movement history & stock adjust"
                        >
                          <History className="size-3.5" />
                        </Button>
                        {itemCanEdit ? (
                          <>
                            <Button
                              onClick={() => onOpenEditItem(item)}
                              variant="ghost"
                              size="icon-xs"
                              className="text-muted-foreground hover:text-foreground"
                              title="Edit item metadata"
                            >
                              <Edit3 className="size-3.5" />
                            </Button>

                            <Button
                              onClick={() => setDeleteConfirmItem(item)}
                              variant="ghost"
                              size="icon-xs"
                              className="text-muted-foreground hover:text-destructive"
                              title="Delete item"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </>
                        ) : (
                          <span className="text-muted-foreground/60 text-[11px] ml-1">Read-only</span>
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
      {!isLoadingItems && filteredItems.length > 0 && (
        <p className="text-xs text-muted-foreground px-0.5">
          Showing {filteredItems.length} item{filteredItems.length !== 1 ? 's' : ''}
          {search && ` matching "${search}"`}
          {sourceFilter !== 'ALL' && ` (${sourceFilter === 'PO' ? 'PO Synced' : 'Manual'} only)`}
        </p>
      )}

      {/* ── Delete Confirmation Alert Dialog ────────────────────── */}
      <AlertDialog
        open={!!deleteConfirmItem}
        onOpenChange={(open) => {
          if (!open) setDeleteConfirmItem(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive rounded-full">
              <Trash2 className="size-5" />
            </AlertDialogMedia>
            <AlertDialogTitle>Delete Inventory Item?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to permanently delete inventory item{' '}
              <span className="font-semibold text-foreground">{deleteConfirmItem?.name}</span>
              {deleteConfirmItem?.partNumber ? ` (${deleteConfirmItem.partNumber})` : ''}? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeleting}
              onClick={handleConfirmDeleteItem}
            >
              {isDeleting ? 'Deleting...' : 'Delete Item'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Item Detail & Movement History Sheet ──────────────── */}
      <ItemDetailModal
        item={detailItem}
        isOpen={!!detailItem}
        onClose={() => setDetailItem(null)}
      />

    </div>
  );
};

