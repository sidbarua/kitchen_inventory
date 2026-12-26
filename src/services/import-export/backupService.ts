import {
  BACKUP_SCHEMA_VERSION,
  type KitchenBackupPayload,
} from '../../types';
import { generateUuid } from '../../utils/id';
import type { IDataStore } from '../database/repositories';
import type { ActivityService } from '../transactions/activityService';

export interface BackupValidationSummary {
  payload: KitchenBackupPayload;
  inventoryCount: number;
  activeInventoryCount: number;
  transactionCount: number;
  shoppingCount: number;
  activityCount: number;
}

export class BackupService {
  private readonly store: IDataStore;
  private readonly activityService: ActivityService;

  constructor(store: IDataStore, activityService: ActivityService) {
    this.store = store;
    this.activityService = activityService;
  }

  async updateDeviceLabel(deviceLabel: string): Promise<void> {
    const trimmed = deviceLabel.trim() || 'Local Device';
    await this.store.runInTransaction(async () => {
      const current = await this.store.metadata.getSettings();
      await this.store.metadata.saveSettings({
        ...current,
        deviceLabel: trimmed,
      });
    });
  }

  async createJsonBackup(): Promise<{
    json: string;
    fileName: string;
    payload: KitchenBackupPayload;
  }> {
    await this.store.ensureSeededDefaults();
    const now = new Date().toISOString();

    const [
      inventory,
      transactions,
      shoppingList,
      activityLogs,
      importBatches,
      categories,
      locations,
      settings,
    ] = await Promise.all([
      this.store.inventory.getAll({ includeDeleted: true }),
      this.store.transactions.getAll(),
      this.store.shopping.getAll(),
      this.store.activity.getAll(),
      this.store.importBatches.getAll(),
      this.store.metadata.getCategories(),
      this.store.metadata.getLocations(),
      this.store.metadata.getSettings(),
    ]);

    const updatedSettings = {
      ...settings,
      lastBackupAt: now,
    };

    await this.store.runInTransaction(async () => {
      await this.store.metadata.saveSettings(updatedSettings);
    });

    const payload: KitchenBackupPayload = {
      schemaVersion: BACKUP_SCHEMA_VERSION,
      appName: 'kitchen-inventory-manager',
      exportedAt: now,
      deviceLabel: updatedSettings.deviceLabel,
      data: {
        inventory,
        transactions,
        shoppingList,
        activityLogs,
        importBatches,
        categories,
        locations,
        settings: updatedSettings,
      },
    };

    return {
      json: JSON.stringify(payload, null, 2),
      fileName: `kitchen-backup-${now.slice(0, 10)}.json`,
      payload,
    };
  }

  validateJsonBackup(rawText: string): BackupValidationSummary {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error('The selected file is not valid JSON.');
    }

    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Invalid backup structure: expected a JSON object.');
    }

    const candidate = parsed as Partial<KitchenBackupPayload>;
    if (candidate.appName !== 'kitchen-inventory-manager') {
      throw new Error(
        'Unrecognized backup file: missing Kitchen Inventory Manager signature.',
      );
    }
    if (
      typeof candidate.schemaVersion !== 'number' ||
      candidate.schemaVersion > BACKUP_SCHEMA_VERSION ||
      candidate.schemaVersion < 1
    ) {
      throw new Error(
        `Unsupported backup schema version: ${String(candidate.schemaVersion)}.`,
      );
    }
    if (!candidate.data || typeof candidate.data !== 'object') {
      throw new Error('Invalid backup structure: missing "data" section.');
    }

    const { data } = candidate;
    const requiredArrays: Array<keyof KitchenBackupPayload['data']> = [
      'inventory',
      'transactions',
      'shoppingList',
      'activityLogs',
      'importBatches',
      'categories',
      'locations',
    ];
    for (const key of requiredArrays) {
      if (!Array.isArray(data[key])) {
        throw new Error(`Invalid backup structure: "${key}" must be an array.`);
      }
    }
    if (!data.settings || typeof data.settings !== 'object') {
      throw new Error('Invalid backup structure: missing "settings" object.');
    }

    for (const item of data.inventory) {
      if (!item || typeof item.id !== 'string' || typeof item.name !== 'string') {
        throw new Error('Invalid inventory record inside backup file.');
      }
    }
    for (const tx of data.transactions) {
      if (!tx || typeof tx.id !== 'string' || typeof tx.itemId !== 'string') {
        throw new Error('Invalid stock transaction inside backup file.');
      }
    }

    const payload = candidate as KitchenBackupPayload;
    return {
      payload,
      inventoryCount: payload.data.inventory.length,
      activeInventoryCount: payload.data.inventory.filter((i) => i.deletedAt === null)
        .length,
      transactionCount: payload.data.transactions.length,
      shoppingCount: payload.data.shoppingList.length,
      activityCount: payload.data.activityLogs.length,
    };
  }

  async restoreFromBackup(payload: KitchenBackupPayload): Promise<void> {
    await this.store.runInTransaction(async () => {
      await Promise.all([
        this.store.inventory.clearAll(),
        this.store.transactions.clearAll(),
        this.store.shopping.clearAll(),
        this.store.activity.clearAll(),
        this.store.importBatches.clearAll(),
        this.store.metadata.clearCategories(),
        this.store.metadata.clearLocations(),
      ]);

      const { data } = payload;
      if (data.inventory.length > 0) {
        await this.store.inventory.bulkUpsert(data.inventory);
      }
      if (data.transactions.length > 0) {
        await this.store.transactions.bulkAdd(data.transactions);
      }
      if (data.shoppingList.length > 0) {
        await this.store.shopping.bulkUpsert(data.shoppingList);
      }
      if (data.activityLogs.length > 0) {
        await this.store.activity.bulkAdd(data.activityLogs);
      }
      if (data.importBatches.length > 0) {
        await this.store.importBatches.bulkAdd(data.importBatches);
      }
      if (data.categories.length > 0) {
        await this.store.metadata.bulkUpsertCategories(data.categories);
      }
      if (data.locations.length > 0) {
        await this.store.metadata.bulkUpsertLocations(data.locations);
      }

      await this.store.metadata.saveSettings({
        id: 'app_settings',
        deviceLabel: data.settings.deviceLabel || 'Local Device',
        lastBackupAt: data.settings.lastBackupAt ?? payload.exportedAt,
        lastExcelExportAt: data.settings.lastExcelExportAt ?? null,
      });

      await this.activityService.log({
        entityType: 'backup',
        entityId: generateUuid(),
        action: 'backup_restored',
        summary: `Restored JSON backup from ${payload.exportedAt} (${data.inventory.length} items, ${data.transactions.length} transactions)`,
        deviceLabel: data.settings.deviceLabel || 'Local Device',
      });
    });
  }
}
