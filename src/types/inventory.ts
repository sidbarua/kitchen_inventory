export const INVENTORY_UNITS = [
  'kg',
  'g',
  'litre',
  'ml',
  'pieces',
  'packets',
  'bottles',
  'boxes',
  'jars',
  'cans',
] as const;

export type InventoryUnit = (typeof INVENTORY_UNITS)[number];

export const ITEM_CONDITIONS = [
  'unopened',
  'opened',
  'in_use',
  'unspecified',
] as const;

export type ItemCondition = (typeof ITEM_CONDITIONS)[number];

export type SyncStatus = 'local_only' | 'pending' | 'synced';

export interface ImportReference {
  batchId: string;
  fileName: string;
  sheetName: string;
  rowNumber: number;
  fileHash: string;
  rawRow: Record<string, string>;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: string | null;
  quantity: number | null;
  unit: InventoryUnit | null;
  originalStatusDescription: string | null;
  condition: ItemCondition;
  primaryLocation: string | null;
  secondaryLocation: string | null;
  expiryDate: string | null;
  minStockThreshold: number | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  importRef: ImportReference | null;
  /** Phase 2 cloud readiness fields (unused in Phase 1). */
  householdId: string | null;
  syncStatus: SyncStatus;
  version: number;
}

export interface NewInventoryItemInput {
  name: string;
  category: string | null;
  quantity: number | null;
  unit: InventoryUnit | null;
  originalStatusDescription?: string | null;
  condition?: ItemCondition;
  primaryLocation: string | null;
  secondaryLocation?: string | null;
  expiryDate?: string | null;
  minStockThreshold?: number | null;
  notes?: string;
}

export interface UpdateInventoryItemInput {
  name?: string;
  category?: string | null;
  originalStatusDescription?: string | null;
  condition?: ItemCondition;
  primaryLocation?: string | null;
  secondaryLocation?: string | null;
  expiryDate?: string | null;
  minStockThreshold?: number | null;
  notes?: string;
}

export interface CategoryRecord {
  id: string;
  name: string;
  isDefault: boolean;
  createdAt: string;
}

export type LocationScope = 'primary' | 'secondary' | 'both';

export interface LocationRecord {
  id: string;
  name: string;
  scope: LocationScope;
  isDefault: boolean;
  createdAt: string;
}

export interface AppSettings {
  id: 'app_settings';
  deviceLabel: string;
  lastBackupAt: string | null;
  lastExcelExportAt: string | null;
}

export const DEFAULT_CATEGORIES: readonly string[] = [
  'grocery',
  'ingredient',
  'snack',
  'spices',
  'ready to eat',
  'tea/coffee',
  'dip',
  'dairy',
  'sos',
] as const;

export const DEFAULT_LOCATIONS: ReadonlyArray<{ name: string; scope: LocationScope }> = [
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
] as const;
