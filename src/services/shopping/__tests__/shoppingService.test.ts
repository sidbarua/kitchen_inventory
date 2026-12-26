import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createAppServices } from '../../appServices';
import { createDexieDataStore } from '../../database/dexie/dexieDataStore';

describe('ShoppingService & ActivityService', () => {
  it('suggests low-stock items, updates existing inventory on purchase move, and records activity', async () => {
    const store = createDexieDataStore(`test_shop_${Date.now()}`);
    const services = createAppServices(store);

    const existing = await services.inventory.createItem({
      name: 'Basmati Rice',
      category: 'grocery',
      quantity: 1,
      unit: 'kg',
      condition: 'opened',
      primaryLocation: 'navy blue dabba',
      minStockThreshold: 2,
    });

    const suggestions = await services.shopping.getLowStockSuggestions();
    expect(suggestions.map((s) => s.id)).toContain(existing.id);

    const shoppingItem = await services.shopping.addItem({
      name: 'Basmati Rice',
      category: 'grocery',
      requiredQuantity: 5,
      unit: 'kg',
      linkedInventoryItemId: existing.id,
    });

    // Duplicate entry on shopping list is prevented
    await expect(
      services.shopping.addItem({
        name: 'basmati rice',
        linkedInventoryItemId: existing.id,
      }),
    ).rejects.toThrow(/already on your shopping list/i);

    const toggled = await services.shopping.togglePurchased(shoppingItem.id);
    expect(toggled.purchased).toBe(true);

    // Move purchased item to update existing inventory record
    const updatedInventory = await services.shopping.movePurchasedToInventory({
      shoppingItemId: shoppingItem.id,
      mode: 'update_existing',
      targetInventoryItemId: existing.id,
      quantity: 5,
      unit: 'kg',
    });

    expect(updatedInventory.quantity).toBe(6);

    const allInventory = await services.inventory.listItems();
    expect(allInventory).toHaveLength(1);

    const feed = await services.activity.getActivityFeed();
    expect(feed.some((a) => a.action === 'shopping_added')).toBe(true);
    expect(feed.some((a) => a.action === 'shopping_purchased')).toBe(true);
    expect(feed.some((a) => a.action === 'shopping_moved_to_inventory')).toBe(true);
    expect(feed.some((a) => a.action === 'quantity_changed')).toBe(true);
  });
});
