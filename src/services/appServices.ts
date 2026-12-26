import { createDexieDataStore } from './database/dexie/dexieDataStore';
import type { IDataStore } from './database/repositories';
import { BackupService } from './import-export/backupService';
import { InventoryService } from './inventory/inventoryService';
import { ShoppingService } from './shopping/shoppingService';
import { ActivityService } from './transactions/activityService';
import { createSupabaseDataStore } from './database/supabase/supabaseDataStore';

export interface AppServices {
  store: IDataStore;
  activity: ActivityService;
  inventory: InventoryService;
  shopping: ShoppingService;
  backup: BackupService;
}

export function createAppServices(
  store: IDataStore = typeof window !== 'undefined' && window.location.protocol !== 'file:'
    ? createSupabaseDataStore()
    : createDexieDataStore(),
): AppServices {
  const activity = new ActivityService(store);
  const inventory = new InventoryService(store, activity);
  const shopping = new ShoppingService(store, inventory, activity);
  const backup = new BackupService(store, activity);

  return {
    store,
    activity,
    inventory,
    shopping,
    backup,
  };
}
