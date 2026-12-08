import React, { useState } from 'react';
import { RefreshCw, Plus, Trash2, FileSpreadsheet } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import { inventoryApi } from '../../services/inventoryApi';

// shadcn UI Components
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';

interface POSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const POSyncModal: React.FC<POSyncModalProps> = ({ isOpen, onClose }) => {
  const { projects, showToast, refreshItems } = useInventory();

  const [poNumber, setPoNumber] = useState('');
  const [targetProjectId, setTargetProjectId] = useState<string>('GENERAL');
  const [poItems, setPoItems] = useState<
    Array<{ description: string; partNumber: string; qty: number; unit: string }>
  >([
    { description: '', partNumber: '', qty: 1, unit: 'pcs' },
  ]);

  const [isSyncing, setIsSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAddItemRow = () => {
    setPoItems((prev) => [...prev, { description: '', partNumber: '', qty: 1, unit: 'pcs' }]);
  };

  const handleRemoveRow = (index: number) => {
    if (poItems.length === 1) return;
    setPoItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleRowChange = (index: number, field: string, value: any) => {
    setPoItems((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    );
  };

  const handleSubmitSync = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const validItems = poItems.filter((i) => i.description.trim().length > 0);
    if (validItems.length === 0) {
      setError('Please provide at least one valid item description to synchronize.');
      return;
    }

    try {
      setIsSyncing(true);
      const payloadItems = validItems.map((item) => ({
        description: item.description.trim(),
        partNumber: item.partNumber.trim(),
        qty: Number(item.qty) || 1,
        unit: item.unit.trim() || 'pcs',
        poId: poNumber.trim() || 'PO-SYNC-GENERIC',
        poNumber: poNumber.trim() || undefined,
      }));

      const synced = await inventoryApi.syncPOItems(targetProjectId !== 'GENERAL' ? targetProjectId : null, payloadItems);

      showToast(`Successfully synchronized ${synced.length} item(s) from PO into Inventory!`, 'success');
      await refreshItems();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to synchronize PO items.');
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent maxWidth="2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div>
              <div className="text-base font-bold flex items-center gap-2">
                <span>Import / Sync Items from Purchase Order</span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                  Deprecated
                </span>
              </div>
              <div className="text-xs text-muted-foreground font-normal">
                Deprecated manual sync — prefer recording Goods Received (GRN) from finalised POs in PO Builder.
              </div>
            </div>
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmitSync} className="space-y-4 py-2">
          {error && (
            <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-xl text-destructive text-xs font-medium">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs font-semibold mb-1 block">Purchase Order Reference / PO #</Label>
              <Input
                type="text"
                value={poNumber}
                onChange={(e) => setPoNumber(e.target.value)}
                placeholder="e.g. MIPL/PO/2026/002"
                className="font-mono text-sm"
              />
            </div>

            <div>
              <Label className="text-xs font-semibold mb-1 block">Assign to Project</Label>
              <Select
                value={targetProjectId}
                onValueChange={(val) => setTargetProjectId(val)}
                placeholder="Select target project..."
                className="w-full text-xs h-10"
                options={[
                  { value: 'GENERAL', label: 'General Items (No Project)' },
                  ...projects.map((p) => ({
                    value: p.id,
                    label: `${p.name} (${p.code})`,
                  })),
                ]}
              />
            </div>
          </div>

          {/* Items Table Form */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <Label className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-primary" />
                <span>PO Line Items to Import</span>
              </Label>
              <Button
                type="button"
                onClick={handleAddItemRow}
                variant="ghost"
                size="sm"
                className="text-xs text-primary"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
              >
                Add Item Row
              </Button>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {poItems.map((item, idx) => (
                <div key={idx} className="flex flex-col sm:flex-row gap-2 p-3 bg-muted/40 border border-border rounded-xl text-xs">
                  <div className="flex-1">
                    <Input
                      type="text"
                      placeholder="Item Description *"
                      value={item.description}
                      onChange={(e) => handleRowChange(idx, 'description', e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="w-full sm:w-32">
                    <Input
                      type="text"
                      placeholder="Part #"
                      value={item.partNumber}
                      onChange={(e) => handleRowChange(idx, 'partNumber', e.target.value)}
                      className="h-8 font-mono text-xs"
                    />
                  </div>
                  <div className="w-20">
                    <Input
                      type="number"
                      step="any"
                      placeholder="Qty"
                      value={item.qty}
                      onChange={(e) => handleRowChange(idx, 'qty', e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="w-20">
                    <Input
                      type="text"
                      placeholder="Unit"
                      value={item.unit}
                      onChange={(e) => handleRowChange(idx, 'unit', e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  {poItems.length > 1 && (
                    <Button
                      type="button"
                      onClick={() => handleRemoveRow(idx)}
                      variant="ghost"
                      size="icon-xs"
                      className="self-center hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <DialogFooter className="pt-4 border-t border-border">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isSyncing}>
              Import & Sync Items
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
