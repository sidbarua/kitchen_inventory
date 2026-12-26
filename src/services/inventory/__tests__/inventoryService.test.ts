import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { isLowStock, isOutOfStock, isUnknownQuantity } from '../../../utils/normalize';
import { createAppServices } from '../../appServices';
import { createDexieDataStore } from '../../database/dexie/dexieDataStore';

describe('InventoryService CRUD, quantity management, and stock transactions', () => {
  it('handles unknown quantities, quick adjustments, unit changes, low stock, and soft delete preserving history', async () => {
    const store = createDexieDataStore(`test_inv_${Date.now()}`);
    const services = createAppServices(store);

    // Create item with unknown quantity
    const item = await services.inventory.createItem({
      name: 'Toor Dal',
      category: 'grocery',
      quantity: null,
      unit: 'kg',
      condition: 'unopened',
      primaryLocation: 'brown dabba',
      minStockThreshold: 1,
    });

    expect(item.quantity).toBeNull();
    expect(isUnknownQuantity(item)).toBe(true);
    expect(isOutOfStock(item)).toBe(false);
    expect(isLowStock(item)).toBe(false);

    // Adjust to 2 kg via purchase
    const adj1 = await services.inventory.adjustQuantity({
      itemId: item.id,
      newQuantity: 2,
      newUnit: 'kg',
      transactionType: 'purchase',
      note: 'Bought 2 kg pack',
    });
    expect(adj1.item.quantity).toBe(2);
    expect(adj1.transaction.previousQuantity).toBeNull();
    expect(adj1.transaction.newQuantity).toBe(2);
    expect(adj1.transaction.difference).toBeNull();

    // Decrement to 1 kg (now low stock because threshold is 1)
    const adj2 = await services.inventory.adjustQuantity({
      itemId: item.id,
      newQuantity: 1,
      transactionType: 'consumption',
      note: 'Cooked dal',
    });
    expect(adj2.item.quantity).toBe(1);
    expect(adj2.transaction.difference).toBe(-1);
    expect(isLowStock(adj2.item)).toBe(true);

    // Decrement to 0 kg (out of stock)
    const adj3 = await services.inventory.adjustQuantity({
      itemId: item.id,
      newQuantity: 0,
      transactionType: 'consumption',
    });
    expect(isOutOfStock(adj3.item)).toBe(true);
    expect(isLowStock(adj3.item)).toBe(false);

    // Soft-delete preserves transaction history
    await services.inventory.softDeleteItem(item.id, 'Finished container');
    const activeItems = await services.inventory.listItems();
    expect(activeItems).toHaveLength(0);

    const txHistory = await services.activity.getTransactionsForItem(item.id);
    expect(txHistory.length).toBeGreaterThanOrEqual(4);
    expect(txHistory.some((t) => t.transactionType === 'removal')).toBe(true);
    expect(txHistory.some((t) => t.transactionType === 'purchase')).toBe(true);
  });
});
