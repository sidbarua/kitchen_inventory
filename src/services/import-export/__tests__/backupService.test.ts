import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createAppServices } from '../../appServices';
import { createDexieDataStore } from '../../database/dexie/dexieDataStore';

describe('BackupService (JSON backup/restore)', () => {
  it('restores full state from a validated JSON backup', async () => {
    const dbName = `test_backup_${Date.now()}`;
    const store1 = createDexieDataStore(dbName);
    const services1 = createAppServices(store1);

    const customItem = await services1.inventory.createItem({
      name: 'Filter Coffee',
      category: 'tea/coffee',
      quantity: 2,
      unit: 'packets',
      condition: 'unopened',
      primaryLocation: 'above air fryer',
    });
    await services1.inventory.adjustQuantity({
      itemId: customItem.id,
      newQuantity: 1,
      transactionType: 'consumption',
      note: 'Opened morning batch',
    });
    await services1.shopping.addItem({
      name: 'Jaggery',
      requiredQuantity: 1,
      unit: 'kg',
    });

    // JSON backup export
    const backup = await services1.backup.createJsonBackup();
    expect(backup.payload.data.inventory).toHaveLength(1);
    expect(backup.payload.data.transactions.length).toBeGreaterThanOrEqual(1);
    expect(backup.payload.data.shoppingList).toHaveLength(1);

    const settingsAfterBackup = await store1.metadata.getSettings();
    expect(settingsAfterBackup.lastBackupAt).toBe(backup.payload.exportedAt);

    // 3. Reject invalid JSON backup
    expect(() => services1.backup.validateJsonBackup('{"not":"valid"}')).toThrow(
      /Unrecognized backup file/i,
    );

    // 4. Restore into a separate clean DB (simulating browser wipe / fresh device)
    const store2 = createDexieDataStore(`${dbName}_restored`);
    const services2 = createAppServices(store2);

    await services2.inventory.createItem({
      name: 'Temporary Item To Be Replaced',
      category: 'grocery',
      quantity: 5,
      unit: 'pieces',
      primaryLocation: 'kitchen island',
    });

    const summary = services2.backup.validateJsonBackup(backup.json);
    expect(summary.activeInventoryCount).toBe(1);

    await services2.backup.restoreFromBackup(summary.payload);

    const restoredItems = await services2.inventory.listItems();
    expect(restoredItems).toHaveLength(1);
    expect(
      restoredItems.some((i) => i.name === 'Temporary Item To Be Replaced'),
    ).toBe(false);

    const restoredTxs = await services2.activity.getTransactionsForItem(customItem.id);
    expect(restoredTxs.length).toBeGreaterThanOrEqual(2);

    const restoredShopping = await services2.shopping.listItems();
    expect(restoredShopping).toHaveLength(1);
    expect(restoredShopping[0].name).toBe('Jaggery');
  });
});
