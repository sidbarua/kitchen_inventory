import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const BACKUP_SCHEMA_VERSION = 1;

export const DEFAULT_CATEGORIES = [
  'grocery',
  'ingredient',
  'snack',
  'spices',
  'ready to eat',
  'tea/coffee',
  'dip',
  'dairy',
  'sos',
];

export const DEFAULT_LOCATIONS = [
  { name: 'above water purifier', scope: 'primary' },
  { name: 'above air fryer', scope: 'primary' },
  { name: 'beside fridge', scope: 'primary' },
  { name: 'big blue dabba', scope: 'primary' },
  { name: 'medium blue dabba', scope: 'primary' },
  { name: 'small blue dabba', scope: 'primary' },
  { name: 'navy blue dabba', scope: 'primary' },
  { name: 'brown dabba', scope: 'primary' },
  { name: 'loft cabinet', scope: 'primary' },
  { name: 'spice rack', scope: 'primary' },
  { name: 'kitchen island', scope: 'primary' },
  { name: 'under sink', scope: 'both' },
  { name: 'under kitchen island', scope: 'both' },
  { name: 'in zepto box', scope: 'both' },
];

function createEmptyData() {
  const now = new Date().toISOString();
  return {
    inventory: [],
    transactions: [],
    shoppingList: [],
    activityLogs: [],
    importBatches: [],
    categories: DEFAULT_CATEGORIES.map((name) => ({
      id: randomUUID(),
      name,
      isDefault: true,
      createdAt: now,
    })),
    locations: DEFAULT_LOCATIONS.map((loc) => ({
      id: randomUUID(),
      name: loc.name,
      scope: loc.scope,
      isDefault: true,
      createdAt: now,
    })),
    settings: {
      id: 'app_settings',
      deviceLabel: 'PC Host Server',
      lastBackupAt: null,
      lastExcelExportAt: null,
    },
  };
}

function writeJsonAtomic(filePath, value) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tempPath = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tempPath, JSON.stringify(value, null, 2), 'utf8');
  fs.renameSync(tempPath, filePath);
}

function validateAndExtractBackupData(parsed) {
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup file is not a JSON object.');
  }
  if (parsed.appName !== 'kitchen-inventory-manager' || !parsed.data) {
    throw new Error('Invalid Kitchen Inventory backup payload.');
  }
  const data = parsed.data;
  const fallback = createEmptyData();
  return {
    inventory: Array.isArray(data.inventory) ? data.inventory : [],
    transactions: Array.isArray(data.transactions) ? data.transactions : [],
    shoppingList: Array.isArray(data.shoppingList) ? data.shoppingList : [],
    activityLogs: Array.isArray(data.activityLogs) ? data.activityLogs : [],
    importBatches: Array.isArray(data.importBatches) ? data.importBatches : [],
    categories:
      Array.isArray(data.categories) && data.categories.length > 0
        ? data.categories
        : fallback.categories,
    locations:
      Array.isArray(data.locations) && data.locations.length > 0
        ? data.locations
        : fallback.locations,
    settings:
      data.settings && typeof data.settings === 'object'
        ? {
            id: 'app_settings',
            deviceLabel: data.settings.deviceLabel || 'PC Host Server',
            lastBackupAt: data.settings.lastBackupAt ?? parsed.exportedAt ?? null,
            lastExcelExportAt: data.settings.lastExcelExportAt ?? null,
          }
        : fallback.settings,
  };
}

export class ServerStateStore {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.backupFilePath = path.join(dataDir, 'kitchen-backup.json');
    this.liveFilePath = path.join(dataDir, 'kitchen-live-state.json');
    this.data = createEmptyData();
    this.revision = 0;
    this.lastSavedBackupAt = null;
  }

  /**
   * Loads state when turning the server ON:
   * - Uses kitchen-backup.json as the canonical baseline.
   * - If kitchen-live-state.json is newer (e.g. abrupt power loss before turn-off),
   *   recovers that newer live state so edits are never lost.
   */
  loadOnStart() {
    fs.mkdirSync(this.dataDir, { recursive: true });
    let loadedSource = 'fresh';

    const hasBackup = fs.existsSync(this.backupFilePath);
    const hasLive = fs.existsSync(this.liveFilePath);

    let chosenPayload = null;
    if (hasBackup && hasLive) {
      const backupMtime = fs.statSync(this.backupFilePath).mtimeMs;
      const liveMtime = fs.statSync(this.liveFilePath).mtimeMs;
      if (liveMtime > backupMtime) {
        try {
          chosenPayload = JSON.parse(fs.readFileSync(this.liveFilePath, 'utf8'));
          loadedSource = 'live-recovery';
        } catch {
          chosenPayload = null;
        }
      }
    }

    if (!chosenPayload && hasBackup) {
      chosenPayload = JSON.parse(fs.readFileSync(this.backupFilePath, 'utf8'));
      loadedSource = 'backup';
    } else if (!chosenPayload && hasLive) {
      chosenPayload = JSON.parse(fs.readFileSync(this.liveFilePath, 'utf8'));
      loadedSource = 'live-recovery';
    }

    if (chosenPayload) {
      this.data = validateAndExtractBackupData(chosenPayload);
      this.lastSavedBackupAt = chosenPayload.exportedAt ?? this.data.settings.lastBackupAt ?? null;
    } else {
      this.data = createEmptyData();
      this.lastSavedBackupAt = null;
    }

    this.revision += 1;
    this.persistLiveSnapshot();
    return {
      loadedSource,
      revision: this.revision,
      summary: this.getSummary(),
    };
  }

  buildBackupPayload(exportedAt = new Date().toISOString()) {
    return {
      schemaVersion: BACKUP_SCHEMA_VERSION,
      appName: 'kitchen-inventory-manager',
      exportedAt,
      deviceLabel: this.data.settings.deviceLabel || 'PC Host Server',
      data: {
        ...this.data,
        settings: {
          ...this.data.settings,
          lastBackupAt: exportedAt,
        },
      },
    };
  }

  persistLiveSnapshot() {
    const payload = this.buildBackupPayload(
      this.data.settings.lastBackupAt ?? new Date().toISOString(),
    );
    writeJsonAtomic(this.liveFilePath, payload);
  }

  /**
   * Overwrites the local kitchen-backup.json file when the server is turned off
   * (or when a manual backup is requested), updating lastBackupAt.
   */
  overwriteBackupOnShutdown() {
    const now = new Date().toISOString();
    this.data.settings = {
      ...this.data.settings,
      lastBackupAt: now,
    };
    const payload = this.buildBackupPayload(now);
    writeJsonAtomic(this.backupFilePath, payload);
    writeJsonAtomic(this.liveFilePath, payload);
    this.lastSavedBackupAt = now;
    return {
      backupFilePath: this.backupFilePath,
      exportedAt: now,
      summary: this.getSummary(),
    };
  }

  getSummary() {
    const activeItems = this.data.inventory.filter((i) => i.deletedAt === null);
    return {
      totalInventoryRecords: this.data.inventory.length,
      activeInventoryCount: activeItems.length,
      transactionCount: this.data.transactions.length,
      shoppingCount: this.data.shoppingList.length,
      activityCount: this.data.activityLogs.length,
      importBatchCount: this.data.importBatches.length,
      lastBackupAt: this.lastSavedBackupAt ?? this.data.settings.lastBackupAt,
      backupFilePath: this.backupFilePath,
      revision: this.revision,
    };
  }

  getFullState() {
    return {
      revision: this.revision,
      data: this.data,
    };
  }

  /**
   * Applies an ordered batch of repository operations from a client transaction
   * atomically against the in-memory store and persists live state.
   */
  applyOperations(ops) {
    if (!Array.isArray(ops)) {
      throw new Error('Operations payload must be an array.');
    }

    // Clone shallow table references so failed ops roll back cleanly
    const next = {
      inventory: [...this.data.inventory],
      transactions: [...this.data.transactions],
      shoppingList: [...this.data.shoppingList],
      activityLogs: [...this.data.activityLogs],
      importBatches: [...this.data.importBatches],
      categories: [...this.data.categories],
      locations: [...this.data.locations],
      settings: { ...this.data.settings },
    };

    const upsertById = (arr, item) => {
      const idx = arr.findIndex((existing) => existing.id === item.id);
      if (idx === -1) {
        arr.push(item);
      } else {
        arr[idx] = item;
      }
    };

    for (const op of ops) {
      switch (op.type) {
        case 'inventory_upsert':
          upsertById(next.inventory, op.item);
          break;
        case 'inventory_bulk_upsert':
          for (const item of op.items) upsertById(next.inventory, item);
          break;
        case 'inventory_clear':
          next.inventory = [];
          break;

        case 'transactions_add':
          upsertById(next.transactions, op.transaction);
          break;
        case 'transactions_bulk_add':
          for (const tx of op.transactions) upsertById(next.transactions, tx);
          break;
        case 'transactions_clear':
          next.transactions = [];
          break;

        case 'shopping_upsert':
          upsertById(next.shoppingList, op.item);
          break;
        case 'shopping_bulk_upsert':
          for (const item of op.items) upsertById(next.shoppingList, item);
          break;
        case 'shopping_delete':
          next.shoppingList = next.shoppingList.filter((i) => i.id !== op.id);
          break;
        case 'shopping_clear':
          next.shoppingList = [];
          break;

        case 'activity_add':
          upsertById(next.activityLogs, op.entry);
          break;
        case 'activity_bulk_add':
          for (const entry of op.entries) upsertById(next.activityLogs, entry);
          break;
        case 'activity_clear':
          next.activityLogs = [];
          break;

        case 'import_batches_add':
          upsertById(next.importBatches, op.batch);
          break;
        case 'import_batches_bulk_add':
          for (const batch of op.batches) upsertById(next.importBatches, batch);
          break;
        case 'import_batches_clear':
          next.importBatches = [];
          break;

        case 'categories_upsert':
          upsertById(next.categories, op.category);
          break;
        case 'categories_bulk_upsert':
          for (const cat of op.categories) upsertById(next.categories, cat);
          break;
        case 'categories_clear':
          next.categories = [];
          break;

        case 'locations_upsert':
          upsertById(next.locations, op.location);
          break;
        case 'locations_bulk_upsert':
          for (const loc of op.locations) upsertById(next.locations, loc);
          break;
        case 'locations_clear':
          next.locations = [];
          break;

        case 'settings_save':
          next.settings = {
            ...next.settings,
            ...op.settings,
            id: 'app_settings',
          };
          break;

        default:
          throw new Error(`Unsupported mutation operation: ${op.type}`);
      }
    }

    this.data = next;
    this.revision += 1;
    this.persistLiveSnapshot();
    return this.revision;
  }
}
