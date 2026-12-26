import Dexie, { type Table } from 'dexie';
import type {
  ActivityLogEntry,
  AppSettings,
  CategoryRecord,
  ImportBatch,
  InventoryItem,
  LocationRecord,
  ShoppingListItem,
  StockTransaction,
} from '../../../types';

export class KitchenDatabase extends Dexie {
  inventory!: Table<InventoryItem, string>;
  transactions!: Table<StockTransaction, string>;
  shoppingList!: Table<ShoppingListItem, string>;
  activityLogs!: Table<ActivityLogEntry, string>;
  importBatches!: Table<ImportBatch, string>;
  categories!: Table<CategoryRecord, string>;
  locations!: Table<LocationRecord, string>;
  settings!: Table<AppSettings, string>;

  constructor(name = 'kitchen_inventory_db_v1') {
    super(name);
    this.version(1).stores({
      inventory: 'id, name, category, primaryLocation, secondaryLocation, condition, updatedAt, deletedAt',
      transactions: 'id, itemId, transactionType, timestamp',
      shoppingList: 'id, name, purchased, linkedInventoryItemId, updatedAt',
      activityLogs: 'id, entityType, entityId, action, timestamp',
      importBatches: 'id, fileHash, importedAt',
      categories: 'id, name',
      locations: 'id, name, scope',
      settings: 'id',
    });
  }
}
