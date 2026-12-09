import React, { useState, useEffect, useRef } from 'react';
import { Package } from 'lucide-react';
import type { InventoryItem } from '../../types/inventory';
import { useInventory } from '../../context/InventoryContext';
import { inventoryApi } from '../../services/inventoryApi';

// shadcn UI Components
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';

interface InventoryItemModalProps {
  item?: InventoryItem | null;
  defaultProjectId?: string | null;
  isOpen: boolean;
  onClose: () => void;
}

export const InventoryItemModal: React.FC<InventoryItemModalProps> = ({
  item,
  defaultProjectId,
  isOpen,
  onClose,
}) => {
  const { projects, showToast, refreshItems } = useInventory();

  const [name, setName] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [quantity, setQuantity] = useState<number>(1);
  const [minQtyStr, setMinQtyStr] = useState<string>('');
  const [unit, setUnit] = useState('pcs');
  const [projectId, setProjectId] = useState<string>('GENERAL');
  const [sourceType, setSourceType] = useState<'MANUAL' | 'PO'>('MANUAL');
  const [sourceId, setSourceId] = useState('');
  const [description, setDescription] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; quantity?: string; minQty?: string }>({});

  useEffect(() => {
    if (isOpen) {
      if (item) {
        setName(item.name);
        setPartNumber(item.partNumber || '');
        setQuantity(item.quantity);
        setMinQtyStr(item.minQty !== null && item.minQty !== undefined ? String(item.minQty) : '');
        setUnit(item.unit || 'pcs');
        setProjectId(item.projectId || 'GENERAL');
        setSourceType(item.sourceType || 'MANUAL');
        setSourceId(item.sourceId || '');
        setDescription(item.description || '');
      } else {
        setName('');
        setPartNumber('');
        setQuantity(1);
        setMinQtyStr('');
        setUnit('pcs');
        setProjectId(defaultProjectId && defaultProjectId !== 'ALL' ? defaultProjectId : 'GENERAL');
        setSourceType('MANUAL');
        setSourceId('');
        setDescription('');
      }
      setError(null);
      setFieldErrors({});
    }
  }, [isOpen, item, defaultProjectId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setError(null);
    setFieldErrors({});

    if (!name.trim()) {
      const msg = 'Item name is required.';
      setFieldErrors({ name: msg });
      setError(msg);
      return;
    }

    const parsedMinQty = minQtyStr.trim() === '' ? null : Number(minQtyStr);
    if (parsedMinQty !== null && (!Number.isFinite(parsedMinQty) || parsedMinQty < 0)) {
      const msg = 'Minimum alert quantity cannot be negative.';
      setFieldErrors({ minQty: msg });
      setError(msg);
      return;
    }

    try {
      submittingRef.current = true;
      setIsSubmitting(true);

      const basePayload = {
        name: name.trim(),
        partNumber: partNumber.trim(),
        minQty: parsedMinQty,
        unit: unit.trim() || 'pcs',
        projectId: projectId !== 'GENERAL' ? projectId : null,
        sourceType,
        sourceId: sourceId.trim() || undefined,
        description: description.trim(),
      };

      if (item) {
        await inventoryApi.updateItem(item.id, basePayload);
        showToast(`Item '${name}' updated successfully!`, 'success');
      } else {
        await inventoryApi.createItem({
          ...basePayload,
          quantity: Number(quantity),
        });
        showToast(`New item '${name}' created successfully!`, 'success');
      }

      await refreshItems();
      onClose();
    } catch (err: any) {
      const msg = err?.message || 'Failed to save inventory item.';
      const lower = msg.toLowerCase();
      setError(msg);
      const mapped: { name?: string; quantity?: string; minQty?: string } = {};
      if (lower.includes('name')) mapped.name = msg;
      if (lower.includes('minqty') || lower.includes('minimum')) mapped.minQty = msg;
      if (lower.includes('quantity') || lower.includes('qty')) mapped.quantity = msg;
      setFieldErrors(mapped);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full sm:w-[50vw] sm:max-w-none flex flex-col h-full p-6">
        <SheetHeader className="p-0 border-b border-border pb-4">
          <SheetTitle className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-primary/10 text-primary border border-primary/20">
              <Package className="w-5 h-5" />
            </div>
            <span>{item ? 'Edit Inventory Item' : 'Add Inventory Item'}</span>
          </SheetTitle>
        </SheetHeader>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col justify-between overflow-hidden mt-4">
          <div className="space-y-4 overflow-y-auto px-1 flex-1 pb-4">
            {error && (
              <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-xl text-destructive text-xs font-medium">
                {error}
              </div>
            )}

            <div>
              <Label className="text-xs font-semibold mb-1 block">
                Item Name <span className="text-destructive">*</span>
              </Label>
              <Input
                type="text"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
                }}
                placeholder="e.g. Stainless Steel Pressure Sensor 0-100 Bar"
                className={`text-sm font-medium ${fieldErrors.name ? 'border-destructive focus-visible:ring-destructive/20' : ''}`}
              />
              {fieldErrors.name && <p className="mt-1 text-[11px] text-destructive">{fieldErrors.name}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-semibold mb-1 block">Part Number / Item Code</Label>
                <Input
                  type="text"
                  value={partNumber}
                  onChange={(e) => setPartNumber(e.target.value)}
                  placeholder="e.g. SENS-PS-100B"
                  className="font-mono text-sm font-medium"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold mb-1 block">Target Project</Label>
                <Select
                  value={projectId}
                  onValueChange={(val) => setProjectId(val)}
                  placeholder="Select target project..."
                  className="w-full h-10 text-xs"
                  options={[
                    { value: 'GENERAL', label: 'General Item (No Project)' },
                    ...projects.map((p) => ({
                      value: p.id,
                      label: `${p.name} (${p.code})`,
                    })),
                  ]}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-semibold mb-1 block">
                  Quantity <span className="text-destructive">*</span>
                </Label>
                <Input
                  type="number"
                  step="any"
                  min={0}
                  required
                  disabled={Boolean(item)}
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="text-sm font-medium"
                />
                {item && (
                  <p className="text-[10px] text-muted-foreground mt-1">
                    Use Manual Stock Adjustment in item details to change quantity.
                  </p>
                )}
              </div>

              <div>
                <Label className="text-xs font-semibold mb-1 block">Unit of Measure</Label>
                <Input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="e.g. pcs, kg, meters, nos"
                  className="text-sm font-medium"
                />
              </div>
            </div>

            <div>
              <Label className="text-xs font-semibold mb-1 block">
                Minimum Stock Alert Threshold (minQty)
              </Label>
              <Input
                type="number"
                step="any"
                min={0}
                value={minQtyStr}
                onChange={(e) => {
                  setMinQtyStr(e.target.value);
                  if (fieldErrors.minQty) setFieldErrors((p) => ({ ...p, minQty: undefined }));
                }}
                placeholder="Optional — alert when stock drops at or below this number"
                className={`text-sm font-medium ${fieldErrors.minQty ? 'border-destructive focus-visible:ring-destructive/20' : ''}`}
              />
              {fieldErrors.minQty && <p className="mt-1 text-[11px] text-destructive">{fieldErrors.minQty}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-semibold mb-1 block">Source Type</Label>
                <Select
                  value={sourceType}
                  onValueChange={(val) => setSourceType(val as 'MANUAL' | 'PO')}
                  placeholder="Select source type..."
                  className="w-full h-10 text-xs"
                  options={[
                    { value: 'MANUAL', label: 'Manual Entry' },
                    { value: 'PO', label: 'Purchase Order (PO)' },
                  ]}
                />
              </div>

              <div>
                <Label className="text-xs font-semibold mb-1 block">Source Reference / PO Number</Label>
                <Input
                  type="text"
                  value={sourceId}
                  onChange={(e) => setSourceId(e.target.value)}
                  placeholder="e.g. MIPL/PO/2026/001"
                  className="text-sm font-medium"
                />
              </div>
            </div>

            <div>
              <Label className="text-xs font-semibold mb-1 block">Description / Notes</Label>
              <Textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Item specification or procurement notes..."
                className="text-sm font-medium resize-none"
              />
            </div>
          </div>

          <SheetFooter className="p-0 border-t border-border pt-4 mt-0 grid grid-cols-2 gap-3 w-full">
            <Button type="button" variant="outline" onClick={onClose} className="w-full">
              Cancel
            </Button>
            <Button type="submit" isLoading={isSubmitting} className="w-full">
              {item ? 'Update Item' : 'Save Item'}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
};
