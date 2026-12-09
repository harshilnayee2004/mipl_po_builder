import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PackageCheck, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { PurchaseOrder } from '../../types';
import { useApp } from '../../context/AppContext';
import { formatDate } from '../../utils/formatters';
import { Modal, Button, Input, Badge } from '../ui';

interface ReceiveGoodsModalProps {
  po: PurchaseOrder | null;
  isOpen: boolean;
  onClose: () => void;
}

interface LineReceiptInput {
  selected: boolean;
  qty: string;
}

export const ReceiveGoodsModal: React.FC<ReceiveGoodsModalProps> = ({
  po,
  isOpen,
  onClose,
}) => {
  const { receiveGoods } = useApp();

  const [receivedDate, setReceivedDate] = useState<string>(
    () => new Date().toISOString().split('T')[0]
  );
  const [notes, setNotes] = useState<string>('');
  const [lineInputs, setLineInputs] = useState<Record<string, LineReceiptInput>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && po) {
      const initial: Record<string, LineReceiptInput> = {};
      for (const item of po.items) {
        const remaining =
          item.remainingQty !== undefined
            ? item.remainingQty
            : Math.max(0, Number(item.qty) - Number(item.receivedQty || 0));
        initial[item.id] = {
          selected: remaining > 0,
          qty: remaining > 0 ? String(remaining) : '0',
        };
      }
      setLineInputs(initial);
      setReceivedDate(new Date().toISOString().split('T')[0]);
      setNotes('');
      setError(null);
    }
  }, [isOpen, po]);

  const selectedLinesPayload = useMemo(() => {
    if (!po) return [];
    const out: Array<{ poItemId: string; qtyReceived: number }> = [];
    for (const item of po.items) {
      const state = lineInputs[item.id];
      if (!state?.selected) continue;
      const qty = Number(state.qty);
      if (Number.isFinite(qty) && qty > 0) {
        out.push({ poItemId: item.id, qtyReceived: qty });
      }
    }
    return out;
  }, [po, lineInputs]);

  if (!po) return null;

  const handleToggleLine = (itemId: string, remaining: number) => {
    setLineInputs((prev) => {
      const current = prev[itemId] || { selected: false, qty: String(remaining) };
      const nextSelected = !current.selected;
      return {
        ...prev,
        [itemId]: {
          selected: nextSelected,
          qty:
            nextSelected && (!current.qty || Number(current.qty) <= 0)
              ? String(remaining)
              : current.qty,
        },
      };
    });
  };

  const handleQtyChange = (itemId: string, val: string) => {
    setLineInputs((prev) => ({
      ...prev,
      [itemId]: {
        selected: Number(val) > 0,
        qty: val,
      },
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setError(null);

    if (selectedLinesPayload.length === 0) {
      setError('Select at least one PO line with received quantity > 0.');
      return;
    }

    for (const line of selectedLinesPayload) {
      const item = po.items.find((i) => i.id === line.poItemId);
      if (!item) continue;
      const remaining =
        item.remainingQty !== undefined
          ? item.remainingQty
          : Math.max(0, Number(item.qty) - Number(item.receivedQty || 0));
      if (line.qtyReceived > remaining + 0.0005) {
        setError(
          `Received qty (${line.qtyReceived}) for "${item.description}" exceeds remaining qty (${remaining}).`
        );
        return;
      }
    }

    try {
      submittingRef.current = true;
      setIsSubmitting(true);
      await receiveGoods(po.id, {
        receivedDate,
        notes: notes.trim() || undefined,
        lines: selectedLinesPayload,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to receive goods.');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Receive Goods — ${po.poNumber}`}
      maxWidth="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200">
          <div>
            <div className="font-semibold text-slate-900">{po.vendorName}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Destination:{' '}
              <span className="font-mono font-medium text-slate-700">
                {po.projectId ? `Project (${po.projectCode || 'Linked'})` : 'General Stock'}
              </span>
            </div>
          </div>
          <Badge status={po.status} />
        </div>

        {error && (
          <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="grn-received-date" className="block font-medium text-slate-600 mb-1">Receipt Date <span className="text-rose-600">*</span></label>
              <Input
                id="grn-received-date"
                type="date"
                value={receivedDate}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setReceivedDate(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
            <div>
              <label htmlFor="grn-notes" className="block font-medium text-slate-600 mb-1">Challan / Receipt Notes</label>
              <Input
                id="grn-notes"
                type="text"
                value={notes}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNotes(e.target.value)}
                placeholder="Optional delivery note or LR number"
                className="h-8 text-xs"
              />
            </div>
          </div>

        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-2 px-3 w-8 text-center">Pick</th>
                <th className="py-2 px-3">Line Item</th>
                <th className="py-2 px-3 text-right">Ordered</th>
                <th className="py-2 px-3 text-right">Received</th>
                <th className="py-2 px-3 text-right">Remaining</th>
                <th className="py-2 px-3 text-right w-28">Receive Now</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {po.items.map((item, idx) => {
                const ordered = Number(item.qty);
                const received = Number(item.receivedQty || 0);
                const remaining =
                  item.remainingQty !== undefined
                    ? Number(item.remainingQty)
                    : Math.max(0, Number((ordered - received).toFixed(3)));
                const isDone = remaining <= 0;
                const state = lineInputs[item.id] || { selected: false, qty: '0' };

                return (
                  <tr
                    key={item.id}
                    className={isDone ? 'bg-slate-50/70 text-slate-400' : 'hover:bg-slate-50'}
                  >
                    <td className="py-2 px-3 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Select line item ${item.description}`}
                        disabled={isDone}
                        checked={Boolean(state.selected && !isDone)}
                        onChange={() => handleToggleLine(item.id, remaining)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <div className="font-medium text-slate-900">
                        <span className="font-mono text-slate-400 mr-1.5">#{item.srNo || idx + 1}</span>
                        {item.description}
                      </div>
                      <div className="text-[10px] text-slate-500">Unit: {item.unit || 'Pcs'}</div>
                    </td>
                    <td className="py-2 px-3 text-right font-mono">{ordered}</td>
                    <td className="py-2 px-3 text-right font-mono text-emerald-700">{received}</td>
                    <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900">
                      {isDone ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 text-[11px]">
                          <CheckCircle2 className="w-3 h-3" /> Done
                        </span>
                      ) : (
                        remaining
                      )}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        max={remaining}
                        aria-label={`Receive quantity for ${item.description}`}
                        disabled={isDone}
                        value={state.qty}
                        onChange={(e) => handleQtyChange(item.id, e.target.value)}
                        className="w-24 h-7 px-2 text-right font-mono text-xs border border-slate-200 rounded bg-white text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {po.goodsReceipts && po.goodsReceipts.length > 0 && (
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-700">
              Previous Goods Receipts ({po.goodsReceipts.length})
            </div>
            <div className="space-y-1 max-h-24 overflow-y-auto">
              {po.goodsReceipts.map((grn) => (
                <div
                  key={grn.id}
                  className="flex items-center justify-between text-[11px] text-slate-600 bg-white px-2.5 py-1 rounded border border-slate-100"
                >
                  <span className="font-mono font-semibold text-slate-800">{grn.grnNumber}</span>
                  <span>
                    {formatDate(grn.receivedDate)} • {grn.lines.length} line(s) • by {grn.receivedBy}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={isSubmitting || selectedLinesPayload.length === 0}
            leftIcon={
              isSubmitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <PackageCheck className="w-3.5 h-3.5" />
              )
            }
          >
            {isSubmitting ? 'Receiving...' : 'Confirm Goods Receipt'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default ReceiveGoodsModal;
