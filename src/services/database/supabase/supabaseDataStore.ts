import type { SupabaseClient } from '@supabase/supabase-js';
import type { IDataStore } from '../repositories';
import type { KitchenBackupPayload } from '../../../types';
import { requireSupabase } from './client';

type State = KitchenBackupPayload['data'];
type TableName = 'inventory' | 'transactions' | 'shopping_list' | 'activity_logs' | 'import_batches' | 'categories' | 'locations' | 'app_settings';
type RecordRow = { id: string; record: Record<string, unknown> };
type Operation = { type: 'upsert'; table: TableName; rows: RecordRow[] };

/** IDataStore adapter for Supabase's shared JSONB record tables. */
export function createSupabaseDataStore(client: SupabaseClient = requireSupabase(), role: 'manager' | 'user' = 'user'): IDataStore {
  const listeners = new Set<() => void>();
  let batch: Operation[] | null = null;
  let realtime: ReturnType<SupabaseClient['channel']> | null = null;
  const notify = () => listeners.forEach((listener) => listener());
  const read = async <T,>(table: TableName): Promise<T[]> => {
    const { data, error } = await client.from(table).select('record');
    if (error) throw error;
    return (data ?? []).map((row) => row.record as T);
  };
  const commit = async (operations: Operation[]) => {
    if (!operations.length) return;
    const { error } = await client.rpc('apply_kitchen_ops', { operations });
    if (error) throw error;
    notify();
  };
  const write = async (operation: Operation) => {
    if (batch) { batch.push(operation); return; }
    await commit([operation]);
  };
  const upsert = async <T extends { id: string }>(table: TableName, values: T[]) => {
    if (!values.length) return;
    const rows: RecordRow[] = values.map((record) => ({ id: record.id, record: record as unknown as Record<string, unknown> }));
    await write({ type: 'upsert', table, rows });
  };
  const clear = async (table: TableName) => {
    if (table !== 'shopping_list' && role !== 'manager') throw new Error('Only a manager can clear this shared data.');
    const { error } = await client.from(table).delete().not('id', 'is', null);
    if (error) throw error;
    notify();
  };
  const tableNames: TableName[] = ['inventory', 'transactions', 'shopping_list', 'activity_logs', 'import_batches', 'categories', 'locations', 'app_settings'];
  const store: IDataStore = {
    inventory: {
      getAll: async (options) => (await read<State['inventory'][number]>(`inventory`)).filter((x) => options?.includeDeleted || x.deletedAt === null),
      getById: async (id) => (await read<State['inventory'][number]>('inventory')).find((x) => x.id === id),
      upsert: (item) => upsert('inventory', [item]), bulkUpsert: (items) => upsert('inventory', items), clearAll: () => clear('inventory'),
    },
    transactions: {
      getAll: async () => (await read<State['transactions'][number]>('transactions')).sort((a, b) => b.timestamp.localeCompare(a.timestamp)), getByItemId: async (id) => (await read<State['transactions'][number]>('transactions')).filter((x) => x.itemId === id).sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
      add: (item) => upsert('transactions', [item]), bulkAdd: (items) => upsert('transactions', items), clearAll: () => clear('transactions'),
    },
    shopping: {
      getAll: () => read('shopping_list'), getById: async (id) => (await read<State['shoppingList'][number]>('shopping_list')).find((x) => x.id === id),
      upsert: (item) => upsert('shopping_list', [item]), bulkUpsert: (items) => upsert('shopping_list', items),
      delete: async (id) => { const { error } = await client.from('shopping_list').delete().eq('id', id); if (error) throw error; notify(); }, clearAll: () => clear('shopping_list'),
    },
    activity: { getAll: async (limit) => { const all = (await read<State['activityLogs'][number]>('activity_logs')).sort((a, b) => b.timestamp.localeCompare(a.timestamp)); return typeof limit === 'number' ? all.slice(0, limit) : all; }, add: (x) => upsert('activity_logs', [x]), bulkAdd: (xs) => upsert('activity_logs', xs), clearAll: () => clear('activity_logs') },
    importBatches: { getAll: () => read('import_batches'), findByFileHash: async (hash) => (await read<State['importBatches'][number]>('import_batches')).find((x) => x.fileHash === hash), add: (x) => upsert('import_batches', [x]), bulkAdd: (xs) => upsert('import_batches', xs), clearAll: () => clear('import_batches') },
    metadata: {
      getCategories: async () => (await read<State['categories'][number]>('categories')).sort((a, b) => a.name.localeCompare(b.name)), upsertCategory: (x) => upsert('categories', [x]), bulkUpsertCategories: (xs) => upsert('categories', xs), clearCategories: () => clear('categories'),
      getLocations: async () => (await read<State['locations'][number]>('locations')).sort((a, b) => a.name.localeCompare(b.name)), upsertLocation: (x) => upsert('locations', [x]), bulkUpsertLocations: (xs) => upsert('locations', xs), clearLocations: () => clear('locations'),
      getSettings: async () => (await read<State['settings']>('app_settings'))[0] ?? { id: 'app_settings', deviceLabel: 'Kitchen Inventory', lastBackupAt: null, lastExcelExportAt: null }, saveSettings: (x) => upsert('app_settings', [x]),
    },
    async runInTransaction<T>(fn: () => Promise<T>) {
      if (batch) return fn();
      batch = [];
      try {
        const result = await fn();
        const operations = batch;
        batch = null;
        await commit(operations);
        return result;
      } catch (error) {
        batch = null;
        throw error;
      }
    },
    async ensureSeededDefaults() {},
    subscribe(listener) {
      listeners.add(listener);
      if (!realtime) {
        realtime = client.channel('kitchen-inventory-shared-data');
        for (const table of tableNames) {
          realtime.on('postgres_changes', { event: '*', schema: 'public', table }, notify);
        }
        realtime.subscribe();
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && realtime) {
          void client.removeChannel(realtime);
          realtime = null;
        }
      };
    },
    notifyChange: notify,
  };
  return store;
}
