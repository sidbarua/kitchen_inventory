import {
  AlertCircle,
  ArrowRightCircle,
  Check,
  PackageCheck,
  Plus,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useStoreRevision } from '../../hooks/useDataRefresh';
import { useServices } from '../../services/ServicesContext';
import {
  INVENTORY_UNITS,
  type CategoryRecord,
  type InventoryItem,
  type InventoryUnit,
  type LocationRecord,
  type ShoppingListItem,
} from '../../types';
import {
  formatCategoryDisplay,
  formatLocationDisplay,
  formatQuantityDisplay,
  normalizeTextKey,
} from '../../utils/normalize';

export function ShoppingListView({
  inventoryItems,
  categories,
  locations,
}: {
  inventoryItems: InventoryItem[];
  categories: CategoryRecord[];
  locations: LocationRecord[];
}) {
  const { shopping } = useServices();
  const revision = useStoreRevision();

  const [items, setItems] = useState<ShoppingListItem[]>([]);
  const [suggestions, setSuggestions] = useState<InventoryItem[]>([]);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [requiredQty, setRequiredQty] = useState('');
  const [unit, setUnit] = useState<InventoryUnit | ''>('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [movingItem, setMovingItem] = useState<ShoppingListItem | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([shopping.listItems(), shopping.getLowStockSuggestions()]).then(
      ([list, low]) => {
        if (!cancelled) {
          setItems(list);
          setSuggestions(low);
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [shopping, revision]);

  const liveInventoryMatches = useMemo(() => {
    const key = normalizeTextKey(name);
    if (!key) return [];
    return inventoryItems.filter((item) => normalizeTextKey(item.name) === key);
  }, [inventoryItems, name]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedQty = requiredQty.trim() === '' ? null : Number(requiredQty.trim());
    if (parsedQty !== null && (!Number.isFinite(parsedQty) || parsedQty < 0)) {
      setError('Required quantity must be 0 or greater.');
      return;
    }

    try {
      await shopping.addItem({
        name,
        category: category || null,
        requiredQuantity: parsedQty,
        unit: unit || null,
        linkedInventoryItemId:
          liveInventoryMatches.length === 1 ? liveInventoryMatches[0].id : null,
        notes,
      });
      setName('');
      setCategory('');
      setRequiredQty('');
      setUnit('');
      setNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add shopping item.');
    }
  };

  const handleAddSuggestion = async (invItem: InventoryItem) => {
    setError(null);
    try {
      await shopping.addItem({
        name: invItem.name,
        category: invItem.category,
        requiredQuantity:
          invItem.minStockThreshold !== null ? invItem.minStockThreshold : 1,
        unit: invItem.unit,
        linkedInventoryItemId: invItem.id,
        notes: 'Suggested from low/out-of-stock item',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add suggestion.');
    }
  };

  const pendingItems = items.filter((i) => !i.purchased && !i.movedToInventoryAt);
  const purchasedPendingMove = items.filter((i) => i.purchased && !i.movedToInventoryAt);
  const movedItems = items.filter((i) => Boolean(i.movedToInventoryAt));

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-[#1F2923]">
          Shopping List
        </h2>
        <p className="text-xs text-[#5C665F]">
          Plan purchases, avoid duplicate inventory entries, and move bought items straight
          into stock.
        </p>
      </div>

      {/* Add to shopping list */}
      <form
        onSubmit={handleAdd}
        className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-4 space-y-3"
      >
        <h3 className="text-sm font-semibold text-[#1F2923]">Add Product</h3>

        {error && (
          <div className="rounded-xl bg-[#FEE2E2] px-3 py-2 text-xs text-[#991B1B]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <div className="sm:col-span-2">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Product name (e.g., Toor Dal)"
              className="w-full rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2.5 text-sm"
            />
          </div>
          <input
            type="number"
            step="any"
            min="0"
            value={requiredQty}
            onChange={(e) => setRequiredQty(e.target.value)}
            placeholder="Qty (optional)"
            className="rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2.5 text-sm"
          />
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value as InventoryUnit | '')}
            className="rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2.5 text-sm"
          >
            <option value="">Unit</option>
            {INVENTORY_UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2 text-xs"
          >
            <option value="">Category (optional)</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {formatCategoryDisplay(c.name)}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes (optional)"
            className="sm:col-span-2 rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2 text-xs"
          />
        </div>

        {liveInventoryMatches.length > 0 && (
          <div className="rounded-xl border border-[#3D6B52]/25 bg-[#E8F0EB] px-3 py-2 text-xs text-[#3D6B52]">
            Already in inventory ({liveInventoryMatches.length} matching{' '}
            {liveInventoryMatches.length === 1 ? 'record' : 'records'}):{' '}
            {liveInventoryMatches
              .map(
                (m) =>
                  `${m.name} (${formatQuantityDisplay(m.quantity, m.unit)}, ${
                    m.primaryLocation ?? 'Unspecified location'
                  })`,
              )
              .join(' · ')}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#3D6B52] px-4 py-2 text-sm font-medium text-white hover:bg-[#325944] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add to List
          </button>
        </div>
      </form>

      {/* Low-stock suggestions */}
      {suggestions.length > 0 && (
        <section className="rounded-2xl border border-[#92400E]/20 bg-[#FEF3C7]/45 p-4 space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#92400E] flex items-center gap-1.5">
            <AlertCircle className="h-4 w-4" />
            Suggested Restock (Low or Out of Stock)
          </h3>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((inv) => (
              <button
                key={inv.id}
                type="button"
                onClick={() => handleAddSuggestion(inv)}
                className="inline-flex items-center gap-2 rounded-xl border border-[#E5E1D8] bg-[#FFFFFF] px-3 py-1.5 text-xs text-[#1F2923] hover:border-[#3D6B52] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-[#3D6B52]" />
                <span className="font-medium">{inv.name}</span>
                <span className="text-[#5C665F]">
                  ({formatQuantityDisplay(inv.quantity, inv.unit)})
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* To Buy */}
      <section className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-4 space-y-3">
        <h3 className="text-sm font-semibold text-[#1F2923] flex items-center gap-2">
          <ShoppingCart className="h-4 w-4 text-[#3D6B52]" />
          To Buy ({pendingItems.length})
        </h3>
        {pendingItems.length === 0 ? (
          <p className="text-xs text-[#5C665F] py-2">Your shopping list is clear.</p>
        ) : (
          <ul className="divide-y divide-[#E5E1D8]">
            {pendingItems.map((item) => {
              const matches = inventoryItems.filter(
                (inv) => normalizeTextKey(inv.name) === normalizeTextKey(item.name),
              );
              return (
                <li
                  key={item.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => shopping.togglePurchased(item.id)}
                      aria-label={`Mark ${item.name} as purchased`}
                      className="mt-0.5 flex h-5 w-5 items-center justify-center rounded-md border border-[#3D6B52] text-transparent hover:bg-[#E8F0EB] cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <div>
                      <p className="text-sm font-medium text-[#1F2923]">{item.name}</p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C665F] mt-0.5">
                        <span>
                          Need: {formatQuantityDisplay(item.requiredQuantity, item.unit)}
                        </span>
                        {item.category && (
                          <span>· {formatCategoryDisplay(item.category)}</span>
                        )}
                        {matches.length > 0 && (
                          <span className="rounded bg-[#E8F0EB] px-1.5 py-0.5 text-[10px] font-medium text-[#3D6B52]">
                            In inventory ({matches.length})
                          </span>
                        )}
                      </div>
                      {item.notes && (
                        <p className="text-[11px] text-[#5C665F] mt-0.5">{item.notes}</p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => shopping.removeItem(item.id)}
                    aria-label={`Remove ${item.name}`}
                    className="self-end sm:self-center rounded-lg p-1.5 text-[#5C665F] hover:bg-[#FEE2E2] hover:text-[#991B1B] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Purchased - Ready to move into Inventory */}
      {purchasedPendingMove.length > 0 && (
        <section className="rounded-2xl border border-[#3D6B52]/30 bg-[#E8F0EB]/50 p-4 space-y-3">
          <h3 className="text-sm font-semibold text-[#1F2923] flex items-center gap-2">
            <PackageCheck className="h-4 w-4 text-[#3D6B52]" />
            Purchased — Move into Inventory ({purchasedPendingMove.length})
          </h3>
          <ul className="space-y-2">
            {purchasedPendingMove.map((item) => (
              <li
                key={item.id}
                className="rounded-xl border border-[#E5E1D8] bg-[#FFFFFF] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => shopping.togglePurchased(item.id)}
                    aria-label={`Unmark ${item.name} as purchased`}
                    className="flex h-5 w-5 items-center justify-center rounded-md bg-[#3D6B52] text-white cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <div>
                    <p className="text-sm font-medium text-[#1F2923] line-through opacity-75">
                      {item.name}
                    </p>
                    <p className="text-xs text-[#5C665F]">
                      {formatQuantityDisplay(item.requiredQuantity, item.unit)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMovingItem(item)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#3D6B52] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#325944] cursor-pointer"
                  >
                    <ArrowRightCircle className="h-3.5 w-3.5" />
                    Move to Inventory
                  </button>
                  <button
                    type="button"
                    onClick={() => shopping.removeItem(item.id)}
                    className="rounded-lg p-1.5 text-[#5C665F] hover:bg-[#FEE2E2] hover:text-[#991B1B] cursor-pointer"
                    aria-label={`Remove ${item.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Recently Moved */}
      {movedItems.length > 0 && (
        <section className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-4 space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5C665F]">
            Completed & Moved to Inventory ({movedItems.length})
          </h3>
          <ul className="divide-y divide-[#E5E1D8] text-xs">
            {movedItems.slice(0, 8).map((item) => (
              <li
                key={item.id}
                className="py-2 flex items-center justify-between text-[#5C665F]"
              >
                <span>
                  {item.name} ({formatQuantityDisplay(item.requiredQuantity, item.unit)})
                </span>
                <button
                  type="button"
                  onClick={() => shopping.removeItem(item.id)}
                  className="text-[#991B1B] hover:underline cursor-pointer"
                >
                  Clear
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {movingItem && (
        <MoveToInventoryModal
          shoppingItem={movingItem}
          inventoryItems={inventoryItems}
          categories={categories}
          locations={locations}
          onClose={() => setMovingItem(null)}
        />
      )}
    </div>
  );
}

function MoveToInventoryModal({
  shoppingItem,
  inventoryItems,
  categories,
  locations,
  onClose,
}: {
  shoppingItem: ShoppingListItem;
  inventoryItems: InventoryItem[];
  categories: CategoryRecord[];
  locations: LocationRecord[];
  onClose: () => void;
}) {
  const { shopping } = useServices();
  const matchingItems = useMemo(
    () =>
      inventoryItems.filter(
        (inv) => normalizeTextKey(inv.name) === normalizeTextKey(shoppingItem.name),
      ),
    [inventoryItems, shoppingItem.name],
  );

  const [mode, setMode] = useState<'update_existing' | 'create_new'>(
    matchingItems.length > 0 ? 'update_existing' : 'create_new',
  );
  const [targetId, setTargetId] = useState(
    shoppingItem.linkedInventoryItemId &&
      matchingItems.some((m) => m.id === shoppingItem.linkedInventoryItemId)
      ? shoppingItem.linkedInventoryItemId
      : (matchingItems[0]?.id ?? ''),
  );
  const [qtyText, setQtyText] = useState(
    shoppingItem.requiredQuantity !== null ? String(shoppingItem.requiredQuantity) : '',
  );
  const [unit, setUnit] = useState<InventoryUnit | ''>(shoppingItem.unit ?? '');
  const [category, setCategory] = useState(shoppingItem.category ?? '');
  const [primaryLocation, setPrimaryLocation] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedQty = qtyText.trim() === '' ? null : Number(qtyText.trim());
    if (parsedQty !== null && (!Number.isFinite(parsedQty) || parsedQty < 0)) {
      setError('Quantity must be zero or greater, or blank for unspecified.');
      return;
    }

    setSaving(true);
    try {
      await shopping.movePurchasedToInventory({
        shoppingItemId: shoppingItem.id,
        mode,
        targetInventoryItemId: mode === 'update_existing' ? targetId : undefined,
        quantity: parsedQty,
        unit: unit || null,
        primaryLocation: primaryLocation || null,
        category: category || null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to move item.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1F2923]/40 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Move purchased item to inventory"
    >
      <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-5 space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-[#E5E1D8]">
          <h3 className="text-base font-semibold text-[#1F2923]">
            Move "{shoppingItem.name}" to Inventory
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#5C665F] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {error && (
            <div className="rounded-xl bg-[#FEE2E2] px-3 py-2 text-xs text-[#991B1B]">
              {error}
            </div>
          )}

          {matchingItems.length > 0 && (
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs font-medium text-[#1F2923] cursor-pointer">
                <input
                  type="radio"
                  checked={mode === 'update_existing'}
                  onChange={() => setMode('update_existing')}
                />
                Update an existing inventory record (recommended)
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-[#1F2923] cursor-pointer">
                <input
                  type="radio"
                  checked={mode === 'create_new'}
                  onChange={() => setMode('create_new')}
                />
                Create a separate new inventory record
              </label>
            </div>
          )}

          {mode === 'update_existing' && matchingItems.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-[#5C665F] mb-1">
                Existing Inventory Record
              </label>
              <select
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2 text-xs"
              >
                {matchingItems.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} — {formatQuantityDisplay(m.quantity, m.unit)} (
                    {formatLocationDisplay(m.primaryLocation, m.secondaryLocation)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {mode === 'create_new' && matchingItems.length > 0 && (
            <div className="rounded-xl bg-[#FEF3C7] px-3 py-2 text-xs text-[#92400E]">
              Note: {matchingItems.length} record(s) named "{shoppingItem.name}" already
              exist. Creating a new record will keep them separate.
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-[#5C665F] mb-1">
                Purchased Quantity
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={qtyText}
                onChange={(e) => setQtyText(e.target.value)}
                placeholder="Unspecified"
                className="w-full rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5C665F] mb-1">Unit</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as InventoryUnit | '')}
                className="w-full rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2 text-sm"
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

          {mode === 'create_new' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-[#5C665F] mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2 text-xs"
                >
                  <option value="">Uncategorized</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {formatCategoryDisplay(c.name)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5C665F] mb-1">
                  Storage Location
                </label>
                <select
                  value={primaryLocation}
                  onChange={(e) => setPrimaryLocation(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2 text-xs"
                >
                  <option value="">Unspecified</option>
                  {locations.map((l) => (
                    <option key={l.id} value={l.name}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E1D8]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E5E1D8] px-3.5 py-2 text-xs font-medium text-[#5C665F] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#3D6B52] px-4 py-2 text-xs font-medium text-white hover:bg-[#325944] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving…' : 'Confirm Move'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
