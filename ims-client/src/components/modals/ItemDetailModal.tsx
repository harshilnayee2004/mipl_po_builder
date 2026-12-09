import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Package, History, ArrowUpRight, ArrowDownRight, SlidersHorizontal, Loader2, AlertCircle } from 'lucide-react';
import type { InventoryItem, StockMovement } from '../../types/inventory';
import { inventoryApi } from '../../services/inventoryApi';
import { useInventory } from '../../context/InventoryContext';
import { formatDateTime, formatIndianNumber } from '../../utils/formatters';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface ItemDetailModalProps {
  item: InventoryItem | null;
  isOpen: boolean;
  onClose: () => void;
}

export const ItemDetailModal: React.FC<ItemDetailModalProps> = ({
  item,
  isOpen,
  onClose,
}) => {
  const { items, canEditProject, refreshItems, showToast } = useInventory();

  const liveItem = (item && items.find((i) => i.id === item.id)) || item;

  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [isLoadingMovements, setIsLoadingMovements] = useState(false);
  const [movementsError, setMovementsError] = useState<string | null>(null);

  const [adjustQty, setAdjustQty] = useState<string>('');
  const [adjustReason, setAdjustReason] = useState<string>('');
  const [isAdjusting, setIsAdjusting] = useState(false);
  const adjustingRef = useRef(false);
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [adjustFieldErrors, setAdjustFieldErrors] = useState<{ qty?: string; reason?: string }>({});

  const fetchMovements = useCallback(async (itemId: string) => {
    setIsLoadingMovements(true);
    setMovementsError(null);
    try {
      const list = await inventoryApi.getItemMovements(itemId);
      setMovements(list);
    } catch (err: any) {
      setMovementsError(err?.message || 'Failed to load stock movement history');
    } finally {
      setIsLoadingMovements(false);
    }
  }, []);

  const liveItemId = liveItem?.id;
  useEffect(() => {
    if (isOpen && liveItemId) {
      fetchMovements(liveItemId);
      setAdjustQty('');
      setAdjustReason('');
      setAdjustError(null);
      setAdjustFieldErrors({});
    }
  }, [isOpen, liveItemId, fetchMovements]);

  if (!liveItem) return null;

  const canAdjust = canEditProject(liveItem.projectId);
  const parsedDelta = Number(adjustQty);
  const previewQty =
    adjustQty.trim() !== '' && Number.isFinite(parsedDelta)
      ? Number((Number(liveItem.quantity) + parsedDelta).toFixed(4))
      : Number(liveItem.quantity);

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adjustingRef.current) return;
    setAdjustError(null);
    setAdjustFieldErrors({});

    if (!Number.isFinite(parsedDelta) || parsedDelta === 0) {
      const msg = 'Enter a non-zero quantity change (e.g. +5 or -2).';
      setAdjustFieldErrors({ qty: msg });
      setAdjustError(msg);
      return;
    }
    if (!adjustReason.trim()) {
      const msg = 'A reason is required for stock adjustments.';
      setAdjustFieldErrors({ reason: msg });
      setAdjustError(msg);
      return;
    }
    if (previewQty < 0) {
      const msg = 'Resulting stock quantity cannot go negative.';
      setAdjustFieldErrors({ qty: msg });
      setAdjustError(msg);
      return;
    }

    try {
      adjustingRef.current = true;
      setIsAdjusting(true);
      await inventoryApi.adjustItemStock(liveItem.id, {
        qty: parsedDelta,
        reason: adjustReason.trim(),
      });
      showToast('Stock adjusted successfully', 'success');
      setAdjustQty('');
      setAdjustReason('');
      await Promise.all([refreshItems(), fetchMovements(liveItem.id)]);
    } catch (err: any) {
      const msg = err?.message || 'Failed to adjust stock';
      const lower = msg.toLowerCase();
      setAdjustError(msg);
      setAdjustFieldErrors({
        qty: lower.includes('qty') || lower.includes('negative') || lower.includes('stock') ? msg : undefined,
        reason: lower.includes('reason') ? msg : undefined,
      });
    } finally {
      adjustingRef.current = false;
      setIsAdjusting(false);
    }
  };

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full sm:w-[52vw] sm:max-w-2xl flex flex-col h-full p-6">
        <SheetHeader className="p-0 border-b border-border pb-4">
          <SheetTitle className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-lg bg-muted border border-border text-foreground flex-shrink-0">
                <Package className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate">{liveItem.name}</div>
                <div className="text-[11px] font-normal text-muted-foreground mt-0.5 flex items-center gap-2">
                  {liveItem.partNumber && <span className="font-mono">{liveItem.partNumber}</span>}
                  <span>{liveItem.project ? `${liveItem.project.name} (${liveItem.project.code})` : 'General Stock'}</span>
                </div>
              </div>
            </div>
            <div className="text-right flex-shrink-0">
              <div className="text-lg font-bold font-mono text-foreground">
                {formatIndianNumber(Number(liveItem.quantity))}
              </div>
              <div className="text-[10px] uppercase text-muted-foreground font-medium">
                {liveItem.unit || 'pcs'} in stock
              </div>
              {liveItem.minQty !== null && liveItem.minQty !== undefined && (
                <div className="mt-1">
                  <Badge
                    variant={Number(liveItem.quantity) <= Number(liveItem.minQty) ? 'warning' : 'outline'}
                    className="text-[10px] h-4 px-1.5 font-mono"
                  >
                    Min: {liveItem.minQty} {liveItem.unit || 'pcs'}
                  </Badge>
                </div>
              )}
            </div>
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto space-y-5 mt-4 pr-1">
          {/* Manual Stock Adjustment (EDITOR/TL or Admin only) */}
          {canAdjust ? (
            <form onSubmit={handleAdjustSubmit} className="p-3.5 rounded-lg border border-border bg-muted/30 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-muted-foreground" />
                  <span>Manual Stock Adjustment</span>
                </div>
                <span className="text-[11px] font-mono text-muted-foreground">
                  Preview qty: <strong className={previewQty < 0 ? 'text-destructive' : 'text-foreground'}>{previewQty}</strong> {liveItem.unit}
                </span>
              </div>

              {adjustError && (
                <div className="p-2 rounded bg-destructive/10 border border-destructive/20 text-destructive text-[11px] flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>{adjustError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <Label className="text-[11px] font-medium mb-1 block">
                    Delta (+/- Qty) <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    type="number"
                    step="any"
                    required
                    value={adjustQty}
                    onChange={(e) => {
                      setAdjustQty(e.target.value);
                      if (adjustFieldErrors.qty) setAdjustFieldErrors((p) => ({ ...p, qty: undefined }));
                    }}
                    placeholder="e.g. +5 or -2"
                    className={`h-8 text-xs font-mono bg-background ${adjustFieldErrors.qty ? 'border-destructive focus-visible:ring-destructive/20' : ''}`}
                  />
                  {adjustFieldErrors.qty && <p className="mt-1 text-[10px] text-destructive">{adjustFieldErrors.qty}</p>}
                </div>
                <div className="sm:col-span-2">
                  <Label className="text-[11px] font-medium mb-1 block">
                    Reason <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    type="text"
                    required
                    value={adjustReason}
                    onChange={(e) => {
                      setAdjustReason(e.target.value);
                      if (adjustFieldErrors.reason) setAdjustFieldErrors((p) => ({ ...p, reason: undefined }));
                    }}
                    placeholder="e.g. Cycle count correction / consumed in assembly"
                    className={`h-8 text-xs bg-background ${adjustFieldErrors.reason ? 'border-destructive focus-visible:ring-destructive/20' : ''}`}
                  />
                  {adjustFieldErrors.reason && <p className="mt-1 text-[10px] text-destructive">{adjustFieldErrors.reason}</p>}
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="submit" size="sm" isLoading={isAdjusting} className="h-7 text-xs">
                  Apply Adjustment
                </Button>
              </div>
            </form>
          ) : (
            <div className="p-3 rounded-lg border border-border bg-muted/20 text-[11px] text-muted-foreground">
              Read-only access: Editor or Team Leader role on this project is required to record manual adjustments.
            </div>
          )}

          {/* Movement History */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <History className="w-3.5 h-3.5 text-muted-foreground" />
              <span>Stock Movement History ({movements.length})</span>
            </div>

            {isLoadingMovements ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading movement ledger...</span>
              </div>
            ) : movementsError ? (
              <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-xs text-destructive">
                {movementsError}
              </div>
            ) : movements.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground border border-dashed border-border rounded-lg">
                No stock movements recorded yet for this item.
              </div>
            ) : (
              <div className="divide-y divide-border border border-border rounded-lg bg-background">
                {movements.map((mv) => {
                  const isPositive = mv.type === 'IN' || (mv.type === 'ADJUST' && mv.qty > 0);
                  const displayQty =
                    mv.type === 'IN'
                      ? `+${mv.qty}`
                      : mv.type === 'OUT'
                        ? `-${mv.qty}`
                        : mv.qty > 0
                          ? `+${mv.qty}`
                          : `${mv.qty}`;

                  return (
                    <div key={mv.id} className="p-3 flex items-start justify-between gap-3 text-xs">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge
                            variant={mv.type === 'IN' ? 'success' : mv.type === 'OUT' ? 'warning' : 'info'}
                            className="text-[10px] h-4 px-1.5 font-mono"
                          >
                            {mv.type}
                          </Badge>
                          <span className="font-medium text-foreground">{mv.reason}</span>
                        </div>
                        <div className="text-[11px] text-muted-foreground flex items-center gap-2 flex-wrap">
                          <span>by {mv.user?.name || mv.user?.email || 'User'}</span>
                          <span>•</span>
                          <span>{formatDateTime(mv.createdAt)}</span>
                          {mv.grnId && (
                            <span className="font-mono text-[10px] bg-muted px-1.5 py-0.2 rounded">
                              GRN Linked
                            </span>
                          )}
                        </div>
                      </div>
                      <div
                        className={`font-mono font-bold text-xs flex items-center gap-0.5 flex-shrink-0 ${
                          isPositive ? 'text-emerald-600' : 'text-amber-700'
                        }`}
                      >
                        {isPositive ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        )}
                        <span>{displayQty}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default ItemDetailModal;
