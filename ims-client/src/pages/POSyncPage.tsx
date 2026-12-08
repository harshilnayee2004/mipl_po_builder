import React, { useState } from 'react';
import { RefreshCw, Plus, Trash2, ArrowRight } from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { inventoryApi } from '../services/inventoryApi';
import { useNavigate } from 'react-router-dom';

// shadcn UI Components
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';

export const POSyncPage: React.FC = () => {
  const { projects, showToast, refreshItems } = useInventory();
  const navigate = useNavigate();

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
      setError('Please enter at least one valid item description to import.');
      return;
    }

    try {
      setIsSyncing(true);
      const payloadItems = validItems.map((item) => ({
        description: item.description.trim(),
        partNumber: item.partNumber.trim(),
        qty: Number(item.qty) || 1,
        unit: item.unit.trim() || 'pcs',
        poId: poNumber.trim() || 'PO-IMPORT',
        poNumber: poNumber.trim() || undefined,
      }));

      const synced = await inventoryApi.syncPOItems(targetProjectId !== 'GENERAL' ? targetProjectId : null, payloadItems);

      showToast(`Successfully imported ${synced.length} item(s) from PO!`, 'success');
      await refreshItems();

      if (targetProjectId !== 'GENERAL') {
        navigate(`/projects/${targetProjectId}/items`);
      } else {
        navigate('/inventory');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to sync PO items.');
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">

      {/* Header Card */}
      <Card className="p-6">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100">
            <RefreshCw className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-foreground">Purchase Order Synchronization Boundary</h1>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                Deprecated
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5 font-medium">
              Deprecated manual sync flow — prefer recording Goods Received (GRN) directly on finalised POs in PO Builder.
            </p>
          </div>
        </div>
      </Card>

      {/* Sync Form Card */}
      <Card className="p-6">
        <form onSubmit={handleSubmitSync} className="space-y-6">
          {error && (
            <div className="p-3.5 bg-destructive/10 border border-destructive/20 rounded-xl text-destructive text-xs font-medium">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs font-semibold mb-1 block">Purchase Order Reference / PO Number</Label>
              <Input
                type="text"
                value={poNumber}
                onChange={(e) => setPoNumber(e.target.value)}
                placeholder="e.g. MIPL/PO/2026-27/MINIROV/002"
                className="font-mono text-sm"
              />
            </div>

            <div>
              <Label className="text-xs font-semibold mb-1 block">Target Project Assignment</Label>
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

          {/* Dynamic Rows */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">
                PO Line Items to Import ({poItems.length})
              </h3>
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

            <div className="space-y-3">
              {poItems.map((item, idx) => (
                <div key={idx} className="flex flex-col sm:flex-row gap-2.5 p-3.5 bg-muted/40 border border-border rounded-xl text-xs">
                  <div className="flex-1">
                    <Label className="text-[10px] text-muted-foreground font-semibold mb-1 block">Item Description *</Label>
                    <Input
                      type="text"
                      placeholder="e.g. Electric Motor 10kW 440V"
                      value={item.description}
                      onChange={(e) => handleRowChange(idx, 'description', e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>

                  <div className="w-full sm:w-36">
                    <Label className="text-[10px] text-muted-foreground font-semibold mb-1 block">Part / Item Code</Label>
                    <Input
                      type="text"
                      placeholder="e.g. MTR-10KW"
                      value={item.partNumber}
                      onChange={(e) => handleRowChange(idx, 'partNumber', e.target.value)}
                      className="h-9 font-mono text-xs"
                    />
                  </div>

                  <div className="w-24">
                    <Label className="text-[10px] text-muted-foreground font-semibold mb-1 block">Quantity</Label>
                    <Input
                      type="number"
                      step="any"
                      value={item.qty}
                      onChange={(e) => handleRowChange(idx, 'qty', e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>

                  <div className="w-24">
                    <Label className="text-[10px] text-muted-foreground font-semibold mb-1 block">Unit</Label>
                    <Input
                      type="text"
                      value={item.unit}
                      onChange={(e) => handleRowChange(idx, 'unit', e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>

                  {poItems.length > 1 && (
                    <Button
                      type="button"
                      onClick={() => handleRemoveRow(idx)}
                      variant="ghost"
                      size="icon-sm"
                      className="self-end mb-0.5 hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
            <Button
              type="submit"
              isLoading={isSyncing}
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              Import & Sync PO Items
            </Button>
          </div>
        </form>
      </Card>

    </div>
  );
};
