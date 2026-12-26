export type ActivityEntityType =
  | 'inventory'
  | 'shopping'
  | 'import'
  | 'backup'
  | 'metadata';

export type ActivityAction =
  | 'item_added'
  | 'item_edited'
  | 'quantity_changed'
  | 'item_removed'
  | 'shopping_added'
  | 'shopping_updated'
  | 'shopping_purchased'
  | 'shopping_removed'
  | 'shopping_moved_to_inventory'
  | 'excel_imported'
  | 'backup_restored'
  | 'category_added'
  | 'location_added';

export interface ActivityLogEntry {
  id: string;
  entityType: ActivityEntityType;
  entityId: string | null;
  action: ActivityAction;
  summary: string;
  details?: Record<string, unknown>;
  timestamp: string;
  deviceLabel: string;
}
