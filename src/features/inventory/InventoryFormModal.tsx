import { Plus, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useServices } from '../../services/ServicesContext';
import {
  INVENTORY_UNITS,
  ITEM_CONDITIONS,
  type CategoryRecord,
  type InventoryItem,
  type InventoryUnit,
  type ItemCondition,
  type LocationRecord,
} from '../../types';
import { formatCategoryDisplay, formatConditionLabel } from '../../utils/normalize';

export function InventoryFormModal({
  item,
  categories,
  locations,
  onClose,
  onSaved,
}: {
  item?: InventoryItem | null;
  categories: CategoryRecord[];
  locations: LocationRecord[];
  onClose: () => void;
  onSaved?: (saved: InventoryItem) => void;
}) {
  const { inventory } = useServices();
  const isEditing = Boolean(item);

  const [name, setName] = useState(item?.name ?? '');
  const [category, setCategory] = useState(item?.category ?? '');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [showNewCategory, setShowNewCategory] = useState(false);

  const [quantityText, setQuantityText] = useState(
    item?.quantity !== null && item?.quantity !== undefined ? String(item.quantity) : '',
  );
  const [unit, setUnit] = useState<InventoryUnit | ''>(item?.unit ?? '');
  const [condition, setCondition] = useState<ItemCondition>(item?.condition ?? 'unspecified');
  const [originalStatusDescription, setOriginalStatusDescription] = useState(
    item?.originalStatusDescription ?? '',
  );

  const [primaryLocation, setPrimaryLocation] = useState(item?.primaryLocation ?? '');
  const [secondaryLocation, setSecondaryLocation] = useState(item?.secondaryLocation ?? '');
  const [newLocationName, setNewLocationName] = useState('');
  const [showNewLocation, setShowNewLocation] = useState<'primary' | 'secondary' | null>(null);

  const [expiryDate, setExpiryDate] = useState(item?.expiryDate ?? '');
  const [minStockText, setMinStockText] = useState(
    item?.minStockThreshold !== null && item?.minStockThreshold !== undefined
      ? String(item.minStockThreshold)
      : '',
  );
  const [notes, setNotes] = useState(item?.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreateCategory = async () => {
    if (!newCategoryName.trim()) return;
    try {
      const created = await inventory.addCategory(newCategoryName);
      setCategory(created.name);
      setNewCategoryName('');
      setShowNewCategory(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add category.');
    }
  };

  const handleCreateLocation = async () => {
    if (!newLocationName.trim() || !showNewLocation) return;
    try {
      const created = await inventory.addLocation(newLocationName, showNewLocation);
      if (showNewLocation === 'primary') {
        setPrimaryLocation(created.name);
      } else {
        setSecondaryLocation(created.name);
      }
      setNewLocationName('');
      setShowNewLocation(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add location.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedQty = quantityText.trim() === '' ? null : Number(quantityText.trim());
    if (parsedQty !== null && (!Number.isFinite(parsedQty) || parsedQty < 0)) {
      setError('Quantity must be 0 or greater, or left blank for unspecified.');
      return;
    }

    const parsedMin = minStockText.trim() === '' ? null : Number(minStockText.trim());
    if (parsedMin !== null && (!Number.isFinite(parsedMin) || parsedMin < 0)) {
      setError('Minimum stock threshold must be 0 or greater, or left blank.');
      return;
    }

    setSaving(true);
    try {
      let saved: InventoryItem;
      if (item) {
        saved = await inventory.updateItem(item.id, {
          name,
          category: category || null,
          condition,
          originalStatusDescription: originalStatusDescription || null,
          primaryLocation: primaryLocation || null,
          secondaryLocation: secondaryLocation || null,
          expiryDate: expiryDate || null,
          minStockThreshold: parsedMin,
          notes,
        });
      } else {
        saved = await inventory.createItem({
          name,
          category: category || null,
          quantity: parsedQty,
          unit: unit || null,
          condition,
          originalStatusDescription: originalStatusDescription || null,
          primaryLocation: primaryLocation || null,
          secondaryLocation: secondaryLocation || null,
          expiryDate: expiryDate || null,
          minStockThreshold: parsedMin,
          notes,
        });
      }
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save item.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1F2923]/40 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Edit inventory item' : 'Add inventory item'}
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-5 shadow-xl">
        <div className="flex items-center justify-between pb-3 border-b border-[#E5E1D8]">
          <h3 className="text-base font-semibold text-[#1F2923]">
            {isEditing ? 'Edit Item Details' : 'Add Kitchen Item'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#5C665F] hover:bg-[#F7F5F0] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="rounded-xl bg-[#FEE2E2] px-3 py-2 text-xs text-[#991B1B]">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#5C665F] mb-1">
              Item Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Toor Dal"
              className="w-full rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2.5 text-sm text-[#1F2923] focus:border-[#3D6B52] focus:bg-[#FFFFFF] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#5C665F]">Category</label>
                <button
                  type="button"
                  onClick={() => setShowNewCategory((v) => !v)}
                  className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#3D6B52] cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> New
                </button>
              </div>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2.5 text-sm text-[#1F2923] focus:border-[#3D6B52] focus:bg-[#FFFFFF] focus:outline-none"
              >
                <option value="">Uncategorized</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {formatCategoryDisplay(cat.name)}
                  </option>
                ))}
              </select>
              {showNewCategory && (
                <div className="mt-2 flex gap-1.5">
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="Custom category"
                    className="flex-1 rounded-lg border border-[#E5E1D8] px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleCreateCategory}
                    className="rounded-lg bg-[#3D6B52] px-2.5 py-1.5 text-xs font-medium text-white cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C665F] mb-1">
                Condition
              </label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as ItemCondition)}
                className="w-full rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2.5 text-sm text-[#1F2923] focus:border-[#3D6B52] focus:bg-[#FFFFFF] focus:outline-none"
              >
                {ITEM_CONDITIONS.map((cond) => (
                  <option key={cond} value={cond}>
                    {formatConditionLabel(cond)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isEditing && (
            <p className="rounded-xl bg-[#F7F5F0] px-3 py-2 text-xs text-[#5C665F]">
              Quantity & unit adjustments are recorded via the inline{' '}
              <span className="font-medium text-[#1F2923]">[-] [+]</span> controls on the
              inventory card so every change is logged in stock history.
            </p>
          )}

          {!isEditing && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5C665F] mb-1">
                  Initial Quantity (optional)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={quantityText}
                  onChange={(e) => setQuantityText(e.target.value)}
                  placeholder="Unspecified"
                  className="w-full rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2.5 text-sm text-[#1F2923] focus:border-[#3D6B52] focus:bg-[#FFFFFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5C665F] mb-1">
                  Unit
                </label>
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as InventoryUnit | '')}
                  className="w-full rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2.5 text-sm text-[#1F2923] focus:border-[#3D6B52] focus:bg-[#FFFFFF] focus:outline-none"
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
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#5C665F]">
                  Primary Location
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setShowNewLocation((v) => (v === 'primary' ? null : 'primary'))
                  }
                  className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#3D6B52] cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> New
                </button>
              </div>
              <select
                value={primaryLocation}
                onChange={(e) => setPrimaryLocation(e.target.value)}
                className="w-full rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2.5 text-sm text-[#1F2923] focus:border-[#3D6B52] focus:bg-[#FFFFFF] focus:outline-none"
              >
                <option value="">Unspecified location</option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.name}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#5C665F]">
                  Secondary Location
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setShowNewLocation((v) => (v === 'secondary' ? null : 'secondary'))
                  }
                  className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#3D6B52] cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> New
                </button>
              </div>
              <select
                value={secondaryLocation}
                onChange={(e) => setSecondaryLocation(e.target.value)}
                className="w-full rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2.5 text-sm text-[#1F2923] focus:border-[#3D6B52] focus:bg-[#FFFFFF] focus:outline-none"
              >
                <option value="">None</option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.name}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {showNewLocation && (
            <div className="flex gap-1.5 rounded-xl bg-[#F7F5F0] p-2.5">
              <input
                type="text"
                value={newLocationName}
                onChange={(e) => setNewLocationName(e.target.value)}
                placeholder={`New ${showNewLocation} location`}
                className="flex-1 rounded-lg border border-[#E5E1D8] bg-[#FFFFFF] px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={handleCreateLocation}
                className="rounded-lg bg-[#3D6B52] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
              >
                Add Location
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#5C665F] mb-1">
                Min Stock Threshold (optional)
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={minStockText}
                onChange={(e) => setMinStockText(e.target.value)}
                placeholder="None"
                className="w-full rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2.5 text-sm text-[#1F2923] focus:border-[#3D6B52] focus:bg-[#FFFFFF] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5C665F] mb-1">
                Expiry Date (optional)
              </label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2.5 text-sm text-[#1F2923] focus:border-[#3D6B52] focus:bg-[#FFFFFF] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5C665F] mb-1">
              Status / Variety Description
            </label>
            <input
              type="text"
              value={originalStatusDescription}
              onChange={(e) => setOriginalStatusDescription(e.target.value)}
              placeholder="e.g., monsoon malabar, 1 small and 1 big"
              className="w-full rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2.5 text-sm text-[#1F2923] focus:border-[#3D6B52] focus:bg-[#FFFFFF] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5C665F] mb-1">
              Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional storage or brand notes"
              className="w-full rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2 text-sm text-[#1F2923] focus:border-[#3D6B52] focus:bg-[#FFFFFF] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E1D8]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E5E1D8] px-4 py-2 text-sm font-medium text-[#5C665F] hover:bg-[#F7F5F0] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#3D6B52] px-4 py-2 text-sm font-medium text-white hover:bg-[#325944] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving…' : isEditing ? 'Save Changes' : 'Add Item'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
