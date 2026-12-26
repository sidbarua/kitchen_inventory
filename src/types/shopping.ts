import type { InventoryUnit } from './inventory';

export interface ShoppingListItem {
  id: string;
  name: string;
  category: string | null;
  requiredQuantity: number | null;
  unit: InventoryUnit | null;
  purchased: boolean;
  purchasedAt: string | null;
  linkedInventoryItemId: string | null;
  movedToInventoryAt: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface NewShoppingItemInput {
  name: string;
  category?: string | null;
  requiredQuantity?: number | null;
  unit?: InventoryUnit | null;
  linkedInventoryItemId?: string | null;
  notes?: string;
}
