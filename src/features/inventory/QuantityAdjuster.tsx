import { Check, Minus, Plus, SlidersHorizontal, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useServices } from '../../services/ServicesContext';
import {
  INVENTORY_UNITS,
  TRANSACTION_TYPES,
  type InventoryItem,
  type InventoryUnit,
  type TransactionType,
} from '../../types';
import {
  formatQuantityDisplay,
  formatTransactionTypeLabel,
} from '../../utils/normalize';

export function QuantityAdjuster({ item }: { item: InventoryItem }) {
  const { inventory } = useServices();
  const [editing, setEditing] = useState(false);
  const [qtyInput, setQtyInput] = useState(
    item.quantity !== null ? String(item.quantity) : '',
  );
  const [unitInput, setUnitInput] = useState<InventoryUnit | ''>(item.unit ?? '');
  const [txType, setTxType] = useState<TransactionType>('manual_adjustment');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleStep = async (delta: number) => {
    if (busy) return;
    setError(null);
    const current = item.quantity;
    if (current === null && delta < 0) return;
    const nextQty = current === null ? 1 : Math.max(0, Number((current + delta).toFixed(3)));
    const transactionType: TransactionType =
      current === null
        ? 'initial_stock'
        : delta > 0
          ? 'purchase'
          : 'consumption';

    setBusy(true);
    try {
      await inventory.adjustQuantity({
        itemId: item.id,
        newQuantity: nextQty,
        newUnit: item.unit,
        transactionType,
        note:
          delta > 0 ? 'Quick increment (+1)' : 'Quick decrement (-1)',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to adjust quantity.');
    } finally {
      setBusy(false);
    }
  };

  const openEditor = () => {
    setQtyInput(item.quantity !== null ? String(item.quantity) : '');
    setUnitInput(item.unit ?? '');
    setTxType(item.quantity === null ? 'initial_stock' : 'manual_adjustment');
    setNote('');
    setError(null);
    setEditing(true);
  };

  const handleSaveManual = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = qtyInput.trim();
    const parsed = trimmed === '' ? null : Number(trimmed);
    if (parsed !== null && (!Number.isFinite(parsed) || parsed < 0)) {
      setError('Enter a valid non-negative number or leave blank for Unspecified.');
      return;
    }

    setBusy(true);
    try {
      await inventory.adjustQuantity({
        itemId: item.id,
        newQuantity: parsed,
        newUnit: unitInput || null,
        transactionType: txType,
        note,
      });
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update quantity.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="inline-flex items-center rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] p-0.5">
        <button
          type="button"
          onClick={() => handleStep(-1)}
          disabled={busy || item.quantity === null || item.quantity <= 0}
          aria-label={`Decrease quantity for ${item.name}`}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#1F2923] hover:bg-[#FFFFFF] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={openEditor}
          title="Tap to enter exact quantity or change unit"
          className="min-w-[5.25rem] px-2.5 py-1 text-center text-xs font-semibold text-[#1F2923] hover:bg-[#FFFFFF] rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
        >
          <span className={item.quantity === null ? 'text-[#5C665F] font-medium' : ''}>
            {formatQuantityDisplay(item.quantity, item.unit)}
          </span>
          <SlidersHorizontal className="h-3 w-3 text-[#5C665F]" />
        </button>

        <button
          type="button"
          onClick={() => handleStep(1)}
          disabled={busy}
          aria-label={`Increase quantity for ${item.name}`}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#3D6B52] hover:bg-[#FFFFFF] disabled:opacity-35 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {error && <p className="text-[11px] text-[#991B1B]">{error}</p>}

      {editing && (
        <form
          onSubmit={handleSaveManual}
          className="w-full sm:w-72 rounded-xl border border-[#E5E1D8] bg-[#FFFFFF] p-3 shadow-md space-y-2.5 text-left"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#1F2923]">
              Adjust Quantity & Unit
            </span>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="text-[#5C665F] hover:text-[#1F2923] cursor-pointer"
              aria-label="Cancel quantity edit"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-[#5C665F] mb-0.5">
                Quantity
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={qtyInput}
                onChange={(e) => setQtyInput(e.target.value)}
                placeholder="Unspecified"
                className="w-full rounded-lg border border-[#E5E1D8] bg-[#F7F5F0] px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#5C665F] mb-0.5">
                Unit
              </label>
              <select
                value={unitInput}
                onChange={(e) => setUnitInput(e.target.value as InventoryUnit | '')}
                className="w-full rounded-lg border border-[#E5E1D8] bg-[#F7F5F0] px-2 py-1.5 text-xs"
              >
                <option value="">No unit</option>
                {INVENTORY_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-[#5C665F] mb-0.5">
              Transaction Type
            </label>
            <select
              value={txType}
              onChange={(e) => setTxType(e.target.value as TransactionType)}
              className="w-full rounded-lg border border-[#E5E1D8] bg-[#F7F5F0] px-2 py-1.5 text-xs"
            >
              {TRANSACTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {formatTransactionTypeLabel(t)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-[#5C665F] mb-0.5">
              Note (optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Restocked from store"
              className="w-full rounded-lg border border-[#E5E1D8] bg-[#F7F5F0] px-2.5 py-1.5 text-xs"
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setQtyInput('')}
              className="text-[11px] text-[#5C665F] hover:text-[#1F2923] underline cursor-pointer"
            >
              Set Unspecified
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1 rounded-lg bg-[#3D6B52] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#325944] disabled:opacity-50 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" /> Save
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
