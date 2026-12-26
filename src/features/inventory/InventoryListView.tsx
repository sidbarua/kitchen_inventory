import {
  ChevronDown,
  ChevronUp,
  Edit3,
  History,
  MapPin,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useStoreRevision } from '../../hooks/useDataRefresh';
import { useServices } from '../../services/ServicesContext';
import {
  ITEM_CONDITIONS,
  type CategoryRecord,
  type InventoryItem,
  type ItemCondition,
  type LocationRecord,
  type StockTransaction,
} from '../../types';
import {
  formatCategoryDisplay,
  formatConditionLabel,
  formatLocalDateTime,
  formatLocationDisplay,
  formatQuantityDisplay,
  formatTransactionTypeLabel,
  isLowStock,
  isOutOfStock,
  isUnknownQuantity,
  normalizeTextKey,
} from '../../utils/normalize';
import { InventoryFormModal } from './InventoryFormModal';
import { QuantityAdjuster } from './QuantityAdjuster';

export interface InventoryFilterPreset {
  search?: string;
  category?: string;
  location?: string;
  condition?: ItemCondition | 'all';
  stockFilter?: 'all' | 'low_stock' | 'out_of_stock' | 'unknown_qty' | 'needs_review';
  sort?: 'alpha' | 'recent';
}

export function InventoryListView({
  items,
  categories,
  locations,
  preset,
  onPresetConsumed,
}: {
  items: InventoryItem[];
  categories: CategoryRecord[];
  locations: LocationRecord[];
  preset?: InventoryFilterPreset | null;
  onPresetConsumed?: () => void;
}) {
  const { inventory } = useServices();
  const [search, setSearch] = useState(preset?.search ?? '');
  const [categoryFilter, setCategoryFilter] = useState(preset?.category ?? 'all');
  const [locationFilter, setLocationFilter] = useState(preset?.location ?? 'all');
  const [conditionFilter, setConditionFilter] = useState<ItemCondition | 'all'>(
    preset?.condition ?? 'all',
  );
  const [stockFilter, setStockFilter] = useState<
    'all' | 'low_stock' | 'out_of_stock' | 'unknown_qty' | 'needs_review'
  >(preset?.stockFilter ?? 'all');
  const [sortBy, setSortBy] = useState<'alpha' | 'recent'>(preset?.sort ?? 'alpha');

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  useEffect(() => {
    if (!preset) return;
    if (preset.search !== undefined) setSearch(preset.search);
    if (preset.category !== undefined) setCategoryFilter(preset.category);
    if (preset.location !== undefined) setLocationFilter(preset.location);
    if (preset.condition !== undefined) setConditionFilter(preset.condition);
    if (preset.stockFilter !== undefined) setStockFilter(preset.stockFilter);
    if (preset.sort !== undefined) setSortBy(preset.sort);
    onPresetConsumed?.();
  }, [preset, onPresetConsumed]);

  const filteredItems = useMemo(() => {
    const q = normalizeTextKey(search);

    const list = items.filter((item) => {
      if (q) {
        const haystack = normalizeTextKey(
          `${item.name} ${item.originalStatusDescription ?? ''} ${item.primaryLocation ?? ''} ${item.secondaryLocation ?? ''}`,
        );
        if (!haystack.includes(q)) return false;
      }

      if (categoryFilter === '__uncategorized__') {
        if (item.category !== null) return false;
      } else if (categoryFilter !== 'all') {
        if (normalizeTextKey(item.category) !== normalizeTextKey(categoryFilter)) {
          return false;
        }
      }

      if (locationFilter === '__unspecified__') {
        if (item.primaryLocation !== null || item.secondaryLocation !== null) {
          return false;
        }
      } else if (locationFilter !== 'all') {
        const target = normalizeTextKey(locationFilter);
        if (
          normalizeTextKey(item.primaryLocation) !== target &&
          normalizeTextKey(item.secondaryLocation) !== target
        ) {
          return false;
        }
      }

      if (conditionFilter !== 'all' && item.condition !== conditionFilter) {
        return false;
      }

      if (stockFilter === 'low_stock' && !isLowStock(item)) return false;
      if (stockFilter === 'out_of_stock' && !isOutOfStock(item)) return false;
      if (stockFilter === 'unknown_qty' && !isUnknownQuantity(item)) return false;
      if (
        stockFilter === 'needs_review' &&
        item.category !== null &&
        item.primaryLocation !== null
      ) {
        return false;
      }

      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'recent') {
        return b.updatedAt.localeCompare(a.updatedAt);
      }
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
  }, [items, search, categoryFilter, locationFilter, conditionFilter, stockFilter, sortBy]);

  const handleDelete = async (item: InventoryItem) => {
    if (!window.confirm(`Remove "${item.name}" from active inventory? Stock history will be preserved.`)) {
      return;
    }
    await inventory.softDeleteItem(item.id);
    if (expandedId === item.id) {
      setExpandedId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Add button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#1F2923]">
            Inventory
          </h2>
          <p className="text-xs text-[#5C665F]">
            Showing {filteredItems.length} of {items.length} items
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#3D6B52] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#325944] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add Item
        </button>
      </div>

      {/* Search and Filters */}
      <div className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-4 space-y-3">
        <div className="relative">
          <Search className="h-4 w-4 text-[#5C665F] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by item name, variety, or location…"
            className="w-full rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] pl-10 pr-4 py-2.5 text-sm text-[#1F2923] focus:border-[#3D6B52] focus:bg-[#FFFFFF] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2 text-xs text-[#1F2923]"
          >
            <option value="all">All categories</option>
            <option value="__uncategorized__">Uncategorized</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.name}>
                {formatCategoryDisplay(cat.name)}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by location"
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className="rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2 text-xs text-[#1F2923]"
          >
            <option value="all">All locations</option>
            <option value="__unspecified__">Unspecified location</option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.name}>
                {loc.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by condition"
            value={conditionFilter}
            onChange={(e) => setConditionFilter(e.target.value as ItemCondition | 'all')}
            className="rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2 text-xs text-[#1F2923]"
          >
            <option value="all">All conditions</option>
            {ITEM_CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {formatConditionLabel(c)}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort inventory"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'alpha' | 'recent')}
            className="rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2 text-xs text-[#1F2923]"
          >
            <option value="alpha">Sort: A – Z</option>
            <option value="recent">Sort: Recently modified</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'All stock' },
              { id: 'low_stock', label: 'Low stock' },
              { id: 'out_of_stock', label: 'Out of stock' },
              { id: 'unknown_qty', label: 'Unknown qty' },
              { id: 'needs_review', label: 'Missing fields' },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setStockFilter(chip.id)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                stockFilter === chip.id
                  ? 'bg-[#3D6B52] text-white'
                  : 'bg-[#F7F5F0] text-[#5C665F] hover:text-[#1F2923]'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Item List */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-8 text-center">
          <p className="text-sm font-medium text-[#1F2923]">No matching items found</p>
          <p className="mt-1 text-xs text-[#5C665F]">
            Try clearing a filter, or import your Excel workbook from Settings.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredItems.map((item) => {
            const expanded = expandedId === item.id;
            const low = isLowStock(item);
            const out = isOutOfStock(item);
            const missingFields = !item.category || !item.primaryLocation;

            return (
              <div
                key={item.id}
                className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-4 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-[#1F2923] truncate">
                        {item.name}
                      </h3>
                      <span className="rounded-full bg-[#F7F5F0] border border-[#E5E1D8] px-2 py-0.5 text-[11px] font-medium text-[#5C665F]">
                        {formatCategoryDisplay(item.category)}
                      </span>
                      {item.condition !== 'unspecified' && (
                        <span className="rounded-full bg-[#E8F0EB] px-2 py-0.5 text-[11px] font-medium text-[#3D6B52]">
                          {formatConditionLabel(item.condition)}
                        </span>
                      )}
                      {out && (
                        <span className="rounded-full bg-[#FEE2E2] px-2 py-0.5 text-[11px] font-medium text-[#991B1B]">
                          Out of stock
                        </span>
                      )}
                      {low && (
                        <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-medium text-[#92400E]">
                          Low stock
                        </span>
                      )}
                      {missingFields && (
                        <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-medium text-[#92400E]">
                          Missing info
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5C665F]">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        {formatLocationDisplay(item.primaryLocation, item.secondaryLocation)}
                      </span>
                      {item.originalStatusDescription && (
                        <span className="text-[#1F2923]/80">
                          Status: <span className="font-medium">{item.originalStatusDescription}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2">
                    <QuantityAdjuster item={item} />
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : item.id)}
                      aria-expanded={expanded}
                      aria-label={expanded ? `Collapse ${item.name}` : `Expand ${item.name}`}
                      className="rounded-xl border border-[#E5E1D8] p-2 text-[#5C665F] hover:bg-[#F7F5F0] cursor-pointer"
                    >
                      {expanded ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <ExpandedItemDetails
                    item={item}
                    onEdit={() => setEditingItem(item)}
                    onDelete={() => handleDelete(item)}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      {showAddModal && (
        <InventoryFormModal
          categories={categories}
          locations={locations}
          onClose={() => setShowAddModal(false)}
        />
      )}

      {editingItem && (
        <InventoryFormModal
          item={editingItem}
          categories={categories}
          locations={locations}
          onClose={() => setEditingItem(null)}
        />
      )}
    </div>
  );
}

function ExpandedItemDetails({
  item,
  onEdit,
  onDelete,
}: {
  item: InventoryItem;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { activity, inventory } = useServices();
  const revision = useStoreRevision();
  const [transactions, setTransactions] = useState<StockTransaction[]>([]);

  useEffect(() => {
    let cancelled = false;
    activity.getTransactionsForItem(item.id).then((list) => {
      if (!cancelled) setTransactions(list);
    });
    return () => {
      cancelled = true;
    };
  }, [activity, item.id, revision]);

  const handleQuickConditionChange = async (condition: ItemCondition) => {
    await inventory.updateItem(item.id, { condition });
  };

  return (
    <div className="mt-4 pt-3 border-t border-[#E5E1D8] space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div>
          <span className="text-[#5C665F] block">Expiry Date</span>
          <span className="font-medium text-[#1F2923]">
            {item.expiryDate ?? 'Unspecified'}
          </span>
        </div>
        <div>
          <span className="text-[#5C665F] block">Min Threshold</span>
          <span className="font-medium text-[#1F2923]">
            {item.minStockThreshold !== null
              ? `${item.minStockThreshold} ${item.unit ?? ''}`
              : 'Not set'}
          </span>
        </div>
        <div>
          <span className="text-[#5C665F] block">Last Updated</span>
          <span className="font-medium text-[#1F2923]">
            {formatLocalDateTime(item.updatedAt)}
          </span>
        </div>
        <div>
          <span className="text-[#5C665F] block">Source</span>
          <span className="font-medium text-[#1F2923]">
            {item.importRef
              ? `Excel row ${item.importRef.rowNumber}`
              : 'Added in app'}
          </span>
        </div>
      </div>

      {item.notes && (
        <p className="rounded-xl bg-[#F7F5F0] px-3 py-2 text-xs text-[#1F2923]">
          <span className="font-medium">Notes:</span> {item.notes}
        </p>
      )}

      {/* Quick condition toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-[#5C665F] mr-1">Condition:</span>
          {ITEM_CONDITIONS.map((cond) => (
            <button
              key={cond}
              type="button"
              onClick={() => handleQuickConditionChange(cond)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer ${
                item.condition === cond
                  ? 'bg-[#3D6B52] text-white'
                  : 'bg-[#F7F5F0] text-[#5C665F] hover:text-[#1F2923]'
              }`}
            >
              {formatConditionLabel(cond)}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E1D8] px-3 py-1.5 text-xs font-medium text-[#1F2923] hover:bg-[#F7F5F0] cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5" /> Edit
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#991B1B]/20 px-3 py-1.5 text-xs font-medium text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" /> Remove
          </button>
        </div>
      </div>

      {/* Stock Movement History */}
      <div className="rounded-xl bg-[#F7F5F0] p-3">
        <p className="text-xs font-semibold text-[#1F2923] flex items-center gap-1.5">
          <History className="h-3.5 w-3.5 text-[#3D6B52]" />
          Stock Movement History
        </p>
        {transactions.length === 0 ? (
          <p className="mt-1.5 text-xs text-[#5C665F]">
            No quantity adjustments recorded yet.
          </p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {transactions.slice(0, 6).map((tx) => (
              <li
                key={tx.id}
                className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-[#FFFFFF] rounded-lg px-2.5 py-1.5 border border-[#E5E1D8]"
              >
                <div>
                  <span className="font-medium text-[#1F2923]">
                    {formatTransactionTypeLabel(tx.transactionType)}
                  </span>
                  {' · '}
                  <span className="text-[#5C665F]">
                    {formatQuantityDisplay(tx.previousQuantity, tx.previousUnit)} →{' '}
                    {formatQuantityDisplay(tx.newQuantity, tx.newUnit)}
                  </span>
                  {tx.note && (
                    <span className="text-[#5C665F]"> ({tx.note})</span>
                  )}
                </div>
                <span className="text-[#5C665F]">
                  {formatLocalDateTime(tx.timestamp)} · {tx.deviceLabel}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
