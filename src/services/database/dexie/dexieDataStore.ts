import {
  DEFAULT_CATEGORIES,
  DEFAULT_LOCATIONS,
  type AppSettings,
  type CategoryRecord,
  type LocationRecord,
} from '../../../types';
import { generateUuid } from '../../../utils/id';
import type {
  IActivityRepository,
  IDataStore,
  IImportBatchRepository,
  IInventoryRepository,
  IMetadataRepository,
  IShoppingRepository,
  ITransactionRepository,
} from '../repositories';
import { KitchenDatabase } from './db';

export function createDexieDataStore(dbName = 'kitchen_inventory_db_v1'): IDataStore {
  const db = new KitchenDatabase(dbName);
  const listeners = new Set<() => void>();
  let seeded = false;

  const notifyChange = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  const inventory: IInventoryRepository = {
    async getAll(options) {
      const all = await db.inventory.toArray();
      if (options?.includeDeleted) {
        return all;
      }
      return all.filter((item) => item.deletedAt === null);
    },
    async getById(id) {
      return db.inventory.get(id);
    },
    async upsert(item) {
      await db.inventory.put(item);
    },
    async bulkUpsert(items) {
      await db.inventory.bulkPut(items);
    },
    async clearAll() {
      await db.inventory.clear();
    },
  };

  const transactions: ITransactionRepository = {
    async getAll() {
      return db.transactions.orderBy('timestamp').reverse().toArray();
    },
    async getByItemId(itemId) {
      const rows = await db.transactions.where('itemId').equals(itemId).toArray();
      return rows.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    },
    async add(transaction) {
      await db.transactions.put(transaction);
    },
    async bulkAdd(items) {
      await db.transactions.bulkPut(items);
    },
    async clearAll() {
      await db.transactions.clear();
    },
  };

  const shopping: IShoppingRepository = {
    async getAll() {
      return db.shoppingList.orderBy('updatedAt').reverse().toArray();
    },
    async getById(id) {
      return db.shoppingList.get(id);
    },
    async upsert(item) {
      await db.shoppingList.put(item);
    },
    async bulkUpsert(items) {
      await db.shoppingList.bulkPut(items);
    },
    async delete(id) {
      await db.shoppingList.delete(id);
    },
    async clearAll() {
      await db.shoppingList.clear();
    },
  };

  const activity: IActivityRepository = {
    async getAll(limit) {
      const ordered = db.activityLogs.orderBy('timestamp').reverse();
      if (typeof limit === 'number') {
        return ordered.limit(limit).toArray();
      }
      return ordered.toArray();
    },
    async add(entry) {
      await db.activityLogs.put(entry);
    },
    async bulkAdd(entries) {
      await db.activityLogs.bulkPut(entries);
    },
    async clearAll() {
      await db.activityLogs.clear();
    },
  };

  const importBatches: IImportBatchRepository = {
    async getAll() {
      return db.importBatches.orderBy('importedAt').reverse().toArray();
    },
    async findByFileHash(fileHash) {
      return db.importBatches.where('fileHash').equals(fileHash).first();
    },
    async add(batch) {
      await db.importBatches.put(batch);
    },
    async bulkAdd(batches) {
      await db.importBatches.bulkPut(batches);
    },
    async clearAll() {
      await db.importBatches.clear();
    },
  };

  const metadata: IMetadataRepository = {
    async getCategories() {
      return db.categories.orderBy('name').toArray();
    },
    async upsertCategory(category) {
      await db.categories.put(category);
    },
    async bulkUpsertCategories(categories) {
      await db.categories.bulkPut(categories);
    },
    async clearCategories() {
      await db.categories.clear();
    },
    async getLocations() {
      return db.locations.orderBy('name').toArray();
    },
    async upsertLocation(location) {
      await db.locations.put(location);
    },
    async bulkUpsertLocations(locations) {
      await db.locations.bulkPut(locations);
    },
    async clearLocations() {
      await db.locations.clear();
    },
    async getSettings() {
      const existing = await db.settings.get('app_settings');
      if (existing) {
        return existing;
      }
      const fallback: AppSettings = {
        id: 'app_settings',
        deviceLabel: 'Local Device',
        lastBackupAt: null,
        lastExcelExportAt: null,
      };
      await db.settings.put(fallback);
      return fallback;
    },
    async saveSettings(settings) {
      await db.settings.put(settings);
    },
  };

  return {
    inventory,
    transactions,
    shopping,
    activity,
    importBatches,
    metadata,
    async runInTransaction<T>(fn: () => Promise<T>): Promise<T> {
      const result = await db.transaction(
        'rw',
        [
          db.inventory,
          db.transactions,
          db.shoppingList,
          db.activityLogs,
          db.importBatches,
          db.categories,
          db.locations,
          db.settings,
        ],
        fn,
      );
      notifyChange();
      return result;
    },
    async ensureSeededDefaults(): Promise<void> {
      if (seeded) return;
      const now = new Date().toISOString();
      await db.transaction(
        'rw',
        [db.categories, db.locations, db.settings],
        async () => {
          const catCount = await db.categories.count();
          if (catCount === 0) {
            const categoryRows: CategoryRecord[] = DEFAULT_CATEGORIES.map((name) => ({
              id: generateUuid(),
              name,
              isDefault: true,
              createdAt: now,
            }));
            await db.categories.bulkPut(categoryRows);
          }

          const locCount = await db.locations.count();
          if (locCount === 0) {
            const locationRows: LocationRecord[] = DEFAULT_LOCATIONS.map((loc) => ({
              id: generateUuid(),
              name: loc.name,
              scope: loc.scope,
              isDefault: true,
              createdAt: now,
            }));
            await db.locations.bulkPut(locationRows);
          }

          const settings = await db.settings.get('app_settings');
          if (!settings) {
            await db.settings.put({
              id: 'app_settings',
              deviceLabel: 'Local Device',
              lastBackupAt: null,
              lastExcelExportAt: null,
            });
          }
        },
      );
      seeded = true;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    notifyChange,
  };
}
