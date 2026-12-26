import type { ActivityLogEntry } from './activity';
import type { ImportBatch } from './importExport';
import type {
  AppSettings,
  CategoryRecord,
  InventoryItem,
  LocationRecord,
} from './inventory';
import type { ShoppingListItem } from './shopping';
import type { StockTransaction } from './transaction';

export const BACKUP_SCHEMA_VERSION = 1;

export interface KitchenBackupPayload {
  schemaVersion: number;
  appName: 'kitchen-inventory-manager';
  exportedAt: string;
  deviceLabel: string;
  data: {
    inventory: InventoryItem[];
    transactions: StockTransaction[];
    shoppingList: ShoppingListItem[];
    activityLogs: ActivityLogEntry[];
    importBatches: ImportBatch[];
    categories: CategoryRecord[];
    locations: LocationRecord[];
    settings: AppSettings;
  };
}
