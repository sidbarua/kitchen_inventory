import {
  AlertCircle,
  ArrowRight,
  Clock,
  Package,
  Plus,
  Search,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import type { CategoryRecord, InventoryItem, LocationRecord } from '../../types';
import {
  formatCategoryDisplay,
  formatConditionLabel,
  formatLocalDateTime,
  formatQuantityDisplay,
  isLowStock,
  isOutOfStock,
  isUnknownQuantity,
} from '../../utils/normalize';
import type { InventoryFilterPreset } from '../inventory/InventoryListView';
import { InventoryFormModal } from '../inventory/InventoryFormModal';

export function DashboardView({
  items,
  categories,
  locations,
  loading,
  onNavigateInventory,
}: {
  items: InventoryItem[];
  categories: CategoryRecord[];
  locations: LocationRecord[];
  loading: boolean;
  onNavigateInventory: (preset?: InventoryFilterPreset) => void;
}) {
  const [quickSearch, setQuickSearch] = useState('');
  const [showQuickAdd, setShowQuickAdd] = useState(false);

  const stats = useMemo(() => {
    const lowStock = items.filter((i) => isLowStock(i));
    const outOfStock = items.filter((i) => isOutOfStock(i));
    const unknownQty = items.filter((i) => isUnknownQuantity(i));
    const opened = items.filter((i) => i.condition === 'opened');
    const unopened = items.filter((i) => i.condition === 'unopened');
    const missingMetadata = items.filter((i) => !i.category || !i.primaryLocation);

    const todayMs = Date.now();
    const soonThresholdMs = todayMs + 14 * 24 * 60 * 60 * 1000;
    const expiringSoon = items.filter((i) => {
      if (!i.expiryDate) return false;
      const ms = new Date(i.expiryDate).getTime();
      return !Number.isNaN(ms) && ms <= soonThresholdMs;
    });

    const attentionMap = new Map<string, { item: InventoryItem; reason: string }>();
    for (const item of outOfStock) {
      attentionMap.set(item.id, { item, reason: 'Out of stock' });
    }
    for (const item of lowStock) {
      if (!attentionMap.has(item.id)) {
        attentionMap.set(item.id, { item, reason: 'Low stock' });
      }
    }
    for (const item of expiringSoon) {
      if (!attentionMap.has(item.id)) {
        attentionMap.set(item.id, { item, reason: `Expires ${item.expiryDate}` });
      }
    }
    for (const item of missingMetadata) {
      if (!attentionMap.has(item.id)) {
        const missingParts = [
          !item.category ? 'category' : null,
          !item.primaryLocation ? 'location' : null,
        ].filter(Boolean);
        attentionMap.set(item.id, {
          item,
          reason: `Missing ${missingParts.join(' & ')}`,
        });
      }
    }

    const recentlyUpdated = [...items]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 6);

    const categoryCounts = new Map<string, number>();
    for (const item of items) {
      const key = item.category ?? '__uncategorized__';
      categoryCounts.set(key, (categoryCounts.get(key) ?? 0) + 1);
    }

    return {
      total: items.length,
      lowStockCount: lowStock.length,
      outOfStockCount: outOfStock.length,
      unknownQtyCount: unknownQty.length,
      openedCount: opened.length,
      unopenedCount: unopened.length,
      attentionItems: Array.from(attentionMap.values()).slice(0, 8),
      recentlyUpdated,
      categoryBreakdown: Array.from(categoryCounts.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [items]);

  const handleQuickSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    onNavigateInventory({ search: quickSearch.trim() });
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-6 text-sm text-[#5C665F]">
        Loading local inventory…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header + Quick Search & Quick Add */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#1F2923]">
            Pantry check!
          </h2>
          <p className="text-xs text-[#5C665F]">
            Let’s see what’s stocked, running low, or ready to use.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowQuickAdd(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#3D6B52] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#325944] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Quick Add Item
        </button>
      </div>

      {/* Quick Search */}
      <form
        onSubmit={handleQuickSearchSubmit}
        className="flex gap-2 rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-2.5"
      >
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-[#5C665F] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={quickSearch}
            onChange={(e) => setQuickSearch(e.target.value)}
            placeholder="Quick search items, brands, or dabba locations…"
            className="w-full rounded-xl bg-[#F7F5F0] pl-9 pr-3 py-2 text-sm text-[#1F2923] focus:bg-[#FFFFFF] focus:outline-none focus:ring-1 focus:ring-[#3D6B52]"
          />
        </div>
        <button
          type="submit"
          className="rounded-xl bg-[#E8F0EB] px-4 py-2 text-sm font-medium text-[#3D6B52] hover:bg-[#dce8e1] cursor-pointer"
        >
          Search
        </button>
      </form>

      {/* Primary Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatCard
          label="Total records"
          value={stats.total}
          onClick={() => onNavigateInventory({ stockFilter: 'all', condition: 'all', category: 'all' })}
        />
        <StatCard
          label="Low stock"
          value={stats.lowStockCount}
          tone={stats.lowStockCount > 0 ? 'amber' : 'neutral'}
          onClick={() => onNavigateInventory({ stockFilter: 'low_stock' })}
        />
        <StatCard
          label="Out of stock"
          value={stats.outOfStockCount}
          tone={stats.outOfStockCount > 0 ? 'rose' : 'neutral'}
          onClick={() => onNavigateInventory({ stockFilter: 'out_of_stock' })}
        />
        <StatCard
          label="Unknown qty"
          value={stats.unknownQtyCount}
          onClick={() => onNavigateInventory({ stockFilter: 'unknown_qty' })}
        />
        <StatCard
          label="Opened"
          value={stats.openedCount}
          tone="sage"
          onClick={() => onNavigateInventory({ condition: 'opened', stockFilter: 'all' })}
        />
        <StatCard
          label="Unopened"
          value={stats.unopenedCount}
          tone="sage"
          onClick={() => onNavigateInventory({ condition: 'unopened', stockFilter: 'all' })}
        />
      </div>

      {/* Needs Attention & Recently Updated */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#1F2923] flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-[#92400E]" />
              Needs Attention
            </h3>
            <button
              type="button"
              onClick={() => onNavigateInventory({ stockFilter: 'needs_review' })}
              className="text-xs font-medium text-[#3D6B52] inline-flex items-center gap-1 cursor-pointer"
            >
              Review <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {stats.attentionItems.length === 0 ? (
            <p className="text-xs text-[#5C665F] py-3">
              No items flagged for missing fields, low stock, or expiry.
            </p>
          ) : (
            <ul className="divide-y divide-[#E5E1D8]">
              {stats.attentionItems.map(({ item, reason }) => (
                <li
                  key={item.id}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[#1F2923] truncate">{item.name}</p>
                    <p className="text-[#5C665F]">
                      {item.primaryLocation ?? 'Unspecified location'} · Expiry:{' '}
                      {item.expiryDate ?? 'Unspecified'}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-medium text-[#92400E]">
                    {reason}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#1F2923] flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#3D6B52]" />
              Recently Updated
            </h3>
            <button
              type="button"
              onClick={() => onNavigateInventory({ sort: 'recent', stockFilter: 'all' })}
              className="text-xs font-medium text-[#3D6B52] inline-flex items-center gap-1 cursor-pointer"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {stats.recentlyUpdated.length === 0 ? (
            <p className="text-xs text-[#5C665F] py-3">No recently modified items yet.</p>
          ) : (
            <ul className="divide-y divide-[#E5E1D8]">
              {stats.recentlyUpdated.map((item) => (
                <li
                  key={item.id}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[#1F2923] truncate">{item.name}</p>
                    <p className="text-[#5C665F]">
                      {formatConditionLabel(item.condition)} · Updated{' '}
                      {formatLocalDateTime(item.updatedAt)}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-lg bg-[#F7F5F0] px-2 py-1 font-medium text-[#1F2923]">
                    {formatQuantityDisplay(item.quantity, item.unit)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Category Overview */}
      <section className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-4 space-y-3">
        <h3 className="text-sm font-semibold text-[#1F2923] flex items-center gap-2">
          <Package className="h-4 w-4 text-[#3D6B52]" />
          Category Overview
        </h3>
        {stats.categoryBreakdown.length === 0 ? (
          <p className="text-xs text-[#5C665F]">
            Categories will populate once items are added or imported.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
            {stats.categoryBreakdown.map(([catKey, count]) => (
              <button
                key={catKey}
                type="button"
                onClick={() =>
                  onNavigateInventory({
                    category: catKey,
                    stockFilter: 'all',
                    condition: 'all',
                  })
                }
                className="rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2.5 text-left hover:border-[#3D6B52]/50 transition-colors cursor-pointer"
              >
                <p className="text-xs text-[#5C665F] truncate">
                  {catKey === '__uncategorized__'
                    ? 'Uncategorized'
                    : formatCategoryDisplay(catKey)}
                </p>
                <p className="mt-0.5 text-base font-semibold text-[#1F2923]">{count}</p>
              </button>
            ))}
          </div>
        )}
      </section>

      {showQuickAdd && (
        <InventoryFormModal
          categories={categories}
          locations={locations}
          onClose={() => setShowQuickAdd(false)}
        />
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  tone = 'neutral',
  onClick,
}: {
  label: string;
  value: number;
  tone?: 'neutral' | 'sage' | 'amber' | 'rose';
  onClick: () => void;
}) {
  const toneClasses: Record<typeof tone, string> = {
    neutral: 'border-[#E5E1D8] bg-[#FFFFFF] text-[#1F2923]',
    sage: 'border-[#3D6B52]/25 bg-[#E8F0EB]/60 text-[#3D6B52]',
    amber: 'border-[#92400E]/25 bg-[#FEF3C7]/70 text-[#92400E]',
    rose: 'border-[#991B1B]/25 bg-[#FEE2E2]/70 text-[#991B1B]',
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-2xl border p-3.5 text-left transition-transform active:scale-[0.99] cursor-pointer ${toneClasses[tone]}`}
    >
      <p className="text-xs opacity-80">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
    </button>
  );
}
