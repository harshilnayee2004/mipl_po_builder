import React, { useState } from 'react';
import { Package, Search, Plus, RefreshCw, Edit2, Trash2, Loader2, FileText, Tag } from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { useAuth } from '../context/AuthContext';
import type { InventoryItem } from '../types/inventory';
import { inventoryApi } from '../services/inventoryApi';
import { useNavigate } from 'react-router-dom';

// shadcn UI Components
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from '@/components/ui/table';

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
    canEditProject,
    showToast,
    refreshItems,
  } = useInventory();

  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'MANUAL' | 'PO'>('ALL');

  // Filter items logic
  const filteredItems = items.filter((item) => {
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

  const activeProject = projects.find((p) => p.id === selectedProjectId);
  const canEditCurrentScope = selectedProjectId === 'GENERAL' || selectedProjectId === 'ALL'
    ? user?.hasImsAccess || user?.isAdmin
    : canEditProject(selectedProjectId);

  const handleDeleteItem = async (item: InventoryItem) => {
    if (!window.confirm(`Are you sure you want to delete inventory item '${item.name}'?`)) {
      return;
    }

    try {
      await inventoryApi.deleteItem(item.id);
      showToast(`Item '${item.name}' deleted successfully`, 'info');
      await refreshItems();
    } catch (err: any) {
      showToast(err.message || 'Failed to delete item', 'error');
    }
  };

  return (
    <div className="space-y-6">

      {/* Top Header & Filter Controls Card */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-foreground flex items-center gap-2">
              <Package className="w-5 h-5 text-primary" />
              <span>
                {selectedProjectId === 'GENERAL'
                  ? 'General Inventory Items'
                  : activeProject
                    ? `Items: ${activeProject.name} (${activeProject.code})`
                    : 'All Inventory Items'}
              </span>
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5 font-medium">
              Project item requirement tracking and manual / PO-synced inventory.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={onOpenPOSync}
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="w-3.5 h-3.5 text-indigo-600" />}
              className="text-xs"
            >
              PO Sync Import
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
                leftIcon={<Plus className="w-4 h-4" />}
              >
                Add Item
              </Button>
            )}
          </div>
        </div>

        {/* Filters Row */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-3 border-t border-border">

          {/* Search bar */}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, part number, description..."
              className="pl-9 h-9 text-xs"
            />
          </div>

          {/* Scope Dropdown */}
          <Select
            value={selectedProjectId || 'GENERAL'}
            onValueChange={(val) => {
              if (val === 'ALL') {
                navigate('/inventory');
              } else if (val === 'GENERAL') {
                navigate('/inventory/general');
              } else {
                navigate(`/projects/${val}/items`);
              }
            }}
            placeholder="Select view scope..."
            className="w-[240px] h-9 text-xs"
            options={[
              { value: 'ALL', label: 'All Projects & General Items' },
              { value: 'GENERAL', label: 'General Items (No Project)' },
              ...projects.map((p) => ({
                value: p.id,
                label: `${p.name} (${p.code})`,
              })),
            ]}
          />

          {/* Source Filter */}
          <Select
            value={sourceFilter}
            onValueChange={(val) => setSourceFilter(val as 'ALL' | 'MANUAL' | 'PO')}
            placeholder="All Sources"
            className="w-[140px] h-9 text-xs"
            options={[
              { value: 'ALL', label: 'All Sources' },
              { value: 'MANUAL', label: 'Manual Items' },
              { value: 'PO', label: 'PO Synced Items' },
            ]}
          />
        </div>
      </Card>

      {/* Item Table View */}
      {isLoadingItems ? (
        <div className="p-12 text-center text-muted-foreground">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-primary" />
          <p className="text-xs font-medium">Fetching inventory items...</p>
        </div>
      ) : filteredItems.length === 0 ? (
        <Card className="p-12 text-center">
          <Package className="w-12 h-12 text-muted-foreground/40 mx-auto mb-3" />
          <h3 className="text-base font-bold text-foreground">No Inventory Items Found</h3>
          <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1 mb-4">
            {search
              ? `No items matching search query '${search}'`
              : 'There are no inventory items registered for this view scope.'}
          </p>
          {canEditCurrentScope && (
            <Button
              onClick={() => onOpenAddItem(selectedProjectId === 'ALL' ? null : selectedProjectId)}
              size="sm"
              leftIcon={<Plus className="w-4 h-4" />}
              className="mx-auto"
            >
              Add First Inventory Item
            </Button>
          )}
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead className="py-3 px-4 text-xs">Item Name & Details</TableHead>
                <TableHead className="py-3 px-4 text-xs">Part # / Code</TableHead>
                <TableHead className="py-3 px-4 text-xs">Quantity</TableHead>
                <TableHead className="py-3 px-4 text-xs">Project</TableHead>
                <TableHead className="py-3 px-4 text-xs">Source</TableHead>
                <TableHead className="py-3 px-4 text-xs">Created By</TableHead>
                <TableHead className="py-3 px-4 text-right text-xs">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredItems.map((item) => {
                const itemCanEdit = canEditProject(item.projectId);

                return (
                  <TableRow key={item.id} className="group">

                    {/* Name & Description */}
                    <TableCell className="py-3.5 px-4">
                      <div className="font-bold text-foreground text-xs group-hover:text-primary transition-colors">
                        {item.name}
                      </div>
                      {item.description && (
                        <div className="text-muted-foreground text-[11px] line-clamp-1 mt-0.5 font-medium">
                          {item.description}
                        </div>
                      )}
                    </TableCell>

                    {/* Part # */}
                    <TableCell className="py-3.5 px-4 font-mono font-medium text-foreground">
                      {item.partNumber ? (
                        <Badge variant="outline" className="font-mono text-[11px]">
                          {item.partNumber}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>

                    {/* Quantity & Unit */}
                    <TableCell className="py-3.5 px-4">
                      <div className="font-extrabold text-xs text-foreground">
                        {item.quantity}{' '}
                        <span className="text-[11px] font-medium text-muted-foreground">{item.unit || 'pcs'}</span>
                      </div>
                    </TableCell>

                    {/* Project Badge */}
                    <TableCell className="py-3.5 px-4">
                      {item.project ? (
                        <Badge variant="info" className="text-[11px]">
                          <Tag className="w-3 h-3 mr-1" />
                          {item.project.code}
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-[11px]">
                          General Item
                        </Badge>
                      )}
                    </TableCell>

                    {/* Source */}
                    <TableCell className="py-3.5 px-4">
                      {item.sourceType === 'PO' ? (
                        <Badge variant="purple" className="text-[11px]">
                          <FileText className="w-3 h-3 mr-1" />
                          {item.sourceId || 'PO Synced'}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground text-[11px] font-medium">Manual</span>
                      )}
                    </TableCell>

                    {/* Created By */}
                    <TableCell className="py-3.5 px-4 text-muted-foreground text-[11px] font-medium">
                      {item.createdBy}
                    </TableCell>

                    {/* Actions */}
                    <TableCell className="py-3.5 px-4 text-right">
                      {itemCanEdit ? (
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            onClick={() => onOpenEditItem(item)}
                            variant="ghost"
                            size="icon-xs"
                            className="hover:text-primary"
                            title="Edit item"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </Button>

                          <Button
                            onClick={() => handleDeleteItem(item)}
                            variant="ghost"
                            size="icon-xs"
                            className="hover:bg-destructive/10 hover:text-destructive"
                            title="Delete item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      ) : (
                        <span className="text-muted-foreground text-[11px]">Read-only</span>
                      )}
                    </TableCell>

                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}

    </div>
  );
};
