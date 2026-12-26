import type { InventoryItem, ItemCondition, TransactionType } from '../types';

export function normalizeTextKey(value: string | null | undefined): string {
  if (!value) return '';
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function isUnknownQuantity(item: Pick<InventoryItem, 'quantity'>): boolean {
  return item.quantity === null || item.quantity === undefined;
}

export function isOutOfStock(item: Pick<InventoryItem, 'quantity'>): boolean {
  return item.quantity !== null && item.quantity <= 0;
}

export function isLowStock(
  item: Pick<InventoryItem, 'quantity' | 'minStockThreshold'>,
): boolean {
  if (item.quantity === null || item.minStockThreshold === null) {
    return false;
  }
  return item.quantity > 0 && item.quantity <= item.minStockThreshold;
}

export function formatQuantityDisplay(
  quantity: number | null,
  unit: string | null,
): string {
  if (quantity === null || quantity === undefined) {
    return 'Unspecified';
  }
  const formattedQty = Number.isInteger(quantity)
    ? String(quantity)
    : Number(quantity.toFixed(3)).toString();
  return unit ? `${formattedQty} ${unit}` : formattedQty;
}

export function formatConditionLabel(condition: ItemCondition): string {
  switch (condition) {
    case 'unopened':
      return 'Unopened';
    case 'opened':
      return 'Opened';
    case 'in_use':
      return 'In use';
    case 'unspecified':
    default:
      return 'Unspecified';
  }
}

export function formatTransactionTypeLabel(type: TransactionType): string {
  switch (type) {
    case 'initial_stock':
      return 'Initial stock';
    case 'purchase':
      return 'Purchase';
    case 'consumption':
      return 'Consumption';
    case 'manual_adjustment':
      return 'Manual adjustment';
    case 'correction':
      return 'Correction';
    case 'removal':
      return 'Removal';
  }
}

export function formatLocalDateTime(isoString: string | null): string {
  if (!isoString) return 'Never';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatCategoryDisplay(category: string | null): string {
  if (!category) return 'Uncategorized';
  if (category.toLowerCase() === 'sos') return 'SOS';
  return category.charAt(0).toUpperCase() + category.slice(1);
}

export function formatLocationDisplay(
  primaryLocation: string | null,
  secondaryLocation: string | null,
): string {
  if (!primaryLocation && !secondaryLocation) return 'Unspecified location';
  if (primaryLocation && secondaryLocation) {
    return `${primaryLocation} · ${secondaryLocation}`;
  }
  return primaryLocation ?? secondaryLocation ?? 'Unspecified location';
}
