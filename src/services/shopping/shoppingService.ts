import type {
  InventoryItem,
  InventoryUnit,
  NewShoppingItemInput,
  ShoppingListItem,
} from '../../types';
import { generateUuid } from '../../utils/id';
import {
  formatQuantityDisplay,
  isLowStock,
  isOutOfStock,
  normalizeTextKey,
} from '../../utils/normalize';
import type { IDataStore } from '../database/repositories';
import type { InventoryService } from '../inventory/inventoryService';
import type { ActivityService } from '../transactions/activityService';

export class ShoppingService {
  private readonly store: IDataStore;
  private readonly inventoryService: InventoryService;
  private readonly activityService: ActivityService;

  constructor(
    store: IDataStore,
    inventoryService: InventoryService,
    activityService: ActivityService,
  ) {
    this.store = store;
    this.inventoryService = inventoryService;
    this.activityService = activityService;
  }

  async listItems(): Promise<ShoppingListItem[]> {
    return this.store.shopping.getAll();
  }

  async findMatchingInventoryItems(name: string): Promise<InventoryItem[]> {
    const key = normalizeTextKey(name);
    if (!key) return [];
    const activeItems = await this.store.inventory.getAll();
    return activeItems.filter((item) => normalizeTextKey(item.name) === key);
  }

  async getLowStockSuggestions(): Promise<InventoryItem[]> {
    const [activeItems, shoppingItems] = await Promise.all([
      this.store.inventory.getAll(),
      this.store.shopping.getAll(),
    ]);

    const activeShoppingNames = new Set(
      shoppingItems
        .filter((s) => !s.movedToInventoryAt)
        .map((s) => normalizeTextKey(s.name)),
    );
    const activeLinkedIds = new Set(
      shoppingItems
        .filter((s) => !s.movedToInventoryAt && s.linkedInventoryItemId)
        .map((s) => s.linkedInventoryItemId as string),
    );

    return activeItems.filter(
      (item) =>
        (isLowStock(item) || isOutOfStock(item)) &&
        !activeLinkedIds.has(item.id) &&
        !activeShoppingNames.has(normalizeTextKey(item.name)),
    );
  }

  async addItem(input: NewShoppingItemInput): Promise<ShoppingListItem> {
    const trimmedName = input.name.trim();
    if (!trimmedName) {
      throw new Error('Product name is required.');
    }
    if (
      input.requiredQuantity !== undefined &&
      input.requiredQuantity !== null &&
      (!Number.isFinite(input.requiredQuantity) || input.requiredQuantity < 0)
    ) {
      throw new Error('Required quantity must be zero or greater.');
    }

    return this.store.runInTransaction(async () => {
      const existingList = await this.store.shopping.getAll();
      const duplicatePending = existingList.find(
        (s) =>
          !s.movedToInventoryAt &&
          normalizeTextKey(s.name) === normalizeTextKey(trimmedName) &&
          s.linkedInventoryItemId === (input.linkedInventoryItemId ?? null),
      );
      if (duplicatePending) {
        throw new Error(`"${trimmedName}" is already on your shopping list.`);
      }

      const now = new Date().toISOString();
      const item: ShoppingListItem = {
        id: generateUuid(),
        name: trimmedName,
        category: input.category?.trim() || null,
        requiredQuantity: input.requiredQuantity ?? null,
        unit: input.unit ?? null,
        purchased: false,
        purchasedAt: null,
        linkedInventoryItemId: input.linkedInventoryItemId ?? null,
        movedToInventoryAt: null,
        notes: input.notes?.trim() ?? '',
        createdAt: now,
        updatedAt: now,
      };

      await this.store.shopping.upsert(item);
      await this.activityService.log({
        entityType: 'shopping',
        entityId: item.id,
        action: 'shopping_added',
        summary: `Added "${item.name}" (${formatQuantityDisplay(
          item.requiredQuantity,
          item.unit,
        )}) to shopping list`,
        timestamp: now,
      });

      return item;
    });
  }

  async togglePurchased(id: string): Promise<ShoppingListItem> {
    return this.store.runInTransaction(async () => {
      const existing = await this.store.shopping.getById(id);
      if (!existing) {
        throw new Error('Shopping item not found.');
      }
      const now = new Date().toISOString();
      const purchased = !existing.purchased;
      const updated: ShoppingListItem = {
        ...existing,
        purchased,
        purchasedAt: purchased ? now : null,
        updatedAt: now,
      };
      await this.store.shopping.upsert(updated);
      await this.activityService.log({
        entityType: 'shopping',
        entityId: updated.id,
        action: 'shopping_purchased',
        summary: purchased
          ? `Marked "${updated.name}" as purchased`
          : `Unmarked "${updated.name}" as purchased`,
        timestamp: now,
      });
      return updated;
    });
  }

  async removeItem(id: string): Promise<void> {
    await this.store.runInTransaction(async () => {
      const existing = await this.store.shopping.getById(id);
      if (!existing) return;
      await this.store.shopping.delete(id);
      await this.activityService.log({
        entityType: 'shopping',
        entityId: existing.id,
        action: 'shopping_removed',
        summary: `Removed "${existing.name}" from shopping list`,
      });
    });
  }

  async movePurchasedToInventory(params: {
    shoppingItemId: string;
    mode: 'update_existing' | 'create_new';
    targetInventoryItemId?: string;
    quantity: number | null;
    unit: InventoryUnit | null;
    primaryLocation?: string | null;
    category?: string | null;
  }): Promise<InventoryItem> {
    const shoppingItem = await this.store.shopping.getById(params.shoppingItemId);
    if (!shoppingItem) {
      throw new Error('Shopping item not found.');
    }
    if (shoppingItem.movedToInventoryAt) {
      throw new Error('This purchased item has already been moved into inventory.');
    }
    if (
      params.quantity !== null &&
      (!Number.isFinite(params.quantity) || params.quantity < 0)
    ) {
      throw new Error('Quantity must be a non-negative number.');
    }

    let resultItem: InventoryItem;

    if (params.mode === 'update_existing') {
      if (!params.targetInventoryItemId) {
        throw new Error('Please choose an existing inventory item to update.');
      }
      const existing = await this.inventoryService.getItemById(
        params.targetInventoryItemId,
      );
      if (!existing || existing.deletedAt !== null) {
        throw new Error('Target inventory item not found.');
      }

      const addedQty = params.quantity ?? 0;
      const nextQty =
        params.quantity === null
          ? existing.quantity
          : existing.quantity === null
            ? addedQty
            : Number((existing.quantity + addedQty).toFixed(4));

      const adjusted = await this.inventoryService.adjustQuantity({
        itemId: existing.id,
        newQuantity: nextQty,
        newUnit: params.unit ?? existing.unit,
        transactionType: 'purchase',
        note: `Purchased from shopping list (${formatQuantityDisplay(
          params.quantity,
          params.unit,
        )})`,
      });
      resultItem = adjusted.item;
    } else {
      resultItem = await this.inventoryService.createItem({
        name: shoppingItem.name,
        category: params.category ?? shoppingItem.category,
        quantity: params.quantity,
        unit: params.unit,
        condition: 'unopened',
        primaryLocation: params.primaryLocation ?? null,
        notes: shoppingItem.notes,
      });
    }

    await this.store.runInTransaction(async () => {
      const latest = await this.store.shopping.getById(params.shoppingItemId);
      if (!latest) return;
      const now = new Date().toISOString();
      await this.store.shopping.upsert({
        ...latest,
        purchased: true,
        purchasedAt: latest.purchasedAt ?? now,
        linkedInventoryItemId: resultItem.id,
        movedToInventoryAt: now,
        updatedAt: now,
      });
      await this.activityService.log({
        entityType: 'shopping',
        entityId: latest.id,
        action: 'shopping_moved_to_inventory',
        summary: `Moved purchased "${latest.name}" into inventory (${
          params.mode === 'update_existing' ? 'updated existing item' : 'created new item'
        })`,
        timestamp: now,
      });
    });

    return resultItem;
  }
}
