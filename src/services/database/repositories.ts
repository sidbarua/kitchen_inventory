import type {
  ActivityLogEntry,
  AppSettings,
  CategoryRecord,
  ImportBatch,
  InventoryItem,
  LocationRecord,
  ShoppingListItem,
  StockTransaction,
} from '../../types';

export interface IInventoryRepository {
  getAll(options?: { includeDeleted?: boolean }): Promise<InventoryItem[]>;
  getById(id: string): Promise<InventoryItem | undefined>;
  upsert(item: InventoryItem): Promise<void>;
  bulkUpsert(items: InventoryItem[]): Promise<void>;
  clearAll(): Promise<void>;
}

export interface ITransactionRepository {
  getAll(): Promise<StockTransaction[]>;
  getByItemId(itemId: string): Promise<StockTransaction[]>;
  add(transaction: StockTransaction): Promise<void>;
  bulkAdd(transactions: StockTransaction[]): Promise<void>;
  clearAll(): Promise<void>;
}

export interface IShoppingRepository {
  getAll(): Promise<ShoppingListItem[]>;
  getById(id: string): Promise<ShoppingListItem | undefined>;
  upsert(item: ShoppingListItem): Promise<void>;
  bulkUpsert(items: ShoppingListItem[]): Promise<void>;
  delete(id: string): Promise<void>;
  clearAll(): Promise<void>;
}

export interface IActivityRepository {
  getAll(limit?: number): Promise<ActivityLogEntry[]>;
  add(entry: ActivityLogEntry): Promise<void>;
  bulkAdd(entries: ActivityLogEntry[]): Promise<void>;
  clearAll(): Promise<void>;
}

export interface IImportBatchRepository {
  getAll(): Promise<ImportBatch[]>;
  findByFileHash(fileHash: string): Promise<ImportBatch | undefined>;
  add(batch: ImportBatch): Promise<void>;
  bulkAdd(batches: ImportBatch[]): Promise<void>;
  clearAll(): Promise<void>;
}

export interface IMetadataRepository {
  getCategories(): Promise<CategoryRecord[]>;
  upsertCategory(category: CategoryRecord): Promise<void>;
  bulkUpsertCategories(categories: CategoryRecord[]): Promise<void>;
  clearCategories(): Promise<void>;

  getLocations(): Promise<LocationRecord[]>;
  upsertLocation(location: LocationRecord): Promise<void>;
  bulkUpsertLocations(locations: LocationRecord[]): Promise<void>;
  clearLocations(): Promise<void>;

  getSettings(): Promise<AppSettings>;
  saveSettings(settings: AppSettings): Promise<void>;
}

export interface IDataStore {
  inventory: IInventoryRepository;
  transactions: ITransactionRepository;
  shopping: IShoppingRepository;
  activity: IActivityRepository;
  importBatches: IImportBatchRepository;
  metadata: IMetadataRepository;
  runInTransaction<T>(fn: () => Promise<T>): Promise<T>;
  ensureSeededDefaults(): Promise<void>;
  subscribe(listener: () => void): () => void;
  notifyChange(): void;
}
