import type { IDataStore } from './repositories';
import type { KitchenBackupPayload } from '../../types';
import { generateUuid } from '../../utils/id';
import { hostCsrfToken } from '../../components/HostAuthGate';

type State = KitchenBackupPayload['data'];
type Op = Record<string, unknown> & { type: string };

/** IDataStore adapter backed by the PC host's authoritative JSON state. */
export function createHostDataStore(): IDataStore {
  const listeners = new Set<() => void>();
  let data: State | null = null;
  let batch: Op[] | null = null;
  let loading: Promise<void> | null = null;
  const deviceId = sessionStorage.getItem('kitchen-device-id') ?? generateUuid();
  sessionStorage.setItem('kitchen-device-id', deviceId);
  const deviceLabel = localStorage.getItem('kitchen-device-label') ?? `${navigator.platform || 'Device'} browser`;
  const heartbeat = () => { void fetch('/api/heartbeat', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': hostCsrfToken ?? '' }, body: JSON.stringify({ id: deviceId, label: deviceLabel }) }).catch(() => undefined); };
  heartbeat();
  window.setInterval(heartbeat, 8000);
  const notify = () => listeners.forEach((listener) => listener());

  async function request<T>(url: string, init?: RequestInit): Promise<T> {
    const headers = new Headers(init?.headers);
    if (init?.method && init.method !== 'GET') headers.set('X-CSRF-Token', hostCsrfToken ?? '');
    const response = await fetch(url, { ...init, headers, credentials: 'same-origin' });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error ?? `Host request failed (${response.status})`);
    return body as T;
  }
  async function refresh(force = false) {
    if (data && !force) return;
    if (!loading) loading = request<{ data: State }>('/api/state').then((result) => { data = result.data; }).finally(() => { loading = null; });
    await loading;
  }
  const table = (name: keyof State, sortKey: string) => ({
    get: async <T,>(limit?: number): Promise<T[]> => { await refresh(); const rows = [...(data![name] as unknown as T[])].sort((a, b) => String((b as Record<string, unknown>)[sortKey] ?? '').localeCompare(String((a as Record<string, unknown>)[sortKey] ?? ''))); return typeof limit === 'number' ? rows.slice(0, limit) : rows; },
    put: async (kind: string, key: string, value?: unknown) => { await refresh(); const op = { type: kind, [key]: value } as Op; if (batch) batch.push(op); else { await request('/api/ops', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ops: [op] }) }); await refresh(true); notify(); } },
    clear: async (kind: string) => { await refresh(); const op = { type: kind } as Op; if (batch) batch.push(op); else { await request('/api/ops', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ops: [op] }) }); await refresh(true); notify(); } },
  });
  const store = {
    inventory: {
      getAll: async (options?: { includeDeleted?: boolean }) => { await refresh(); const all = data!.inventory; return options?.includeDeleted ? [...all] : all.filter((item) => item.deletedAt === null); },
      getById: async (id: string) => { await refresh(); return data!.inventory.find((item) => item.id === id); },
      upsert: (item: State['inventory'][number]) => table('inventory', 'updatedAt').put('inventory_upsert', 'item', item),
      bulkUpsert: (items: State['inventory']) => table('inventory', 'updatedAt').put('inventory_bulk_upsert', 'items', items),
      clearAll: () => table('inventory', 'updatedAt').clear('inventory_clear'),
    },
    transactions: {
      getAll: () => table('transactions', 'timestamp').get(),
      getByItemId: async (id: string) => { await refresh(); return data!.transactions.filter((row) => row.itemId === id).sort((a,b) => b.timestamp.localeCompare(a.timestamp)); },
      add: (transaction: State['transactions'][number]) => table('transactions','timestamp').put('transactions_add','transaction',transaction),
      bulkAdd: (transactions: State['transactions']) => table('transactions','timestamp').put('transactions_bulk_add','transactions',transactions),
      clearAll: () => table('transactions','timestamp').clear('transactions_clear'),
    },
    shopping: {
      getAll: () => table('shoppingList','updatedAt').get(),
      getById: async (id: string) => { await refresh(); return data!.shoppingList.find((x) => x.id === id); },
      upsert: (item: State['shoppingList'][number]) => table('shoppingList','updatedAt').put('shopping_upsert','item',item),
      bulkUpsert: (items: State['shoppingList']) => table('shoppingList','updatedAt').put('shopping_bulk_upsert','items',items),
      delete: (id: string) => table('shoppingList','updatedAt').put('shopping_delete','id',id),
      clearAll: () => table('shoppingList','updatedAt').clear('shopping_clear'),
    },
    activity: {
      getAll: (limit?: number) => table('activityLogs','timestamp').get(limit),
      add: (entry: State['activityLogs'][number]) => table('activityLogs','timestamp').put('activity_add','entry',entry),
      bulkAdd: (entries: State['activityLogs']) => table('activityLogs','timestamp').put('activity_bulk_add','entries',entries),
      clearAll: () => table('activityLogs','timestamp').clear('activity_clear'),
    },
    importBatches: {
      getAll: () => table('importBatches','importedAt').get(),
      findByFileHash: async (hash: string) => { await refresh(); return data!.importBatches.find((x) => x.fileHash === hash); },
      add: (batch: State['importBatches'][number]) => table('importBatches','importedAt').put('import_batches_add','batch',batch),
      bulkAdd: (batches: State['importBatches']) => table('importBatches','importedAt').put('import_batches_bulk_add','batches',batches),
      clearAll: () => table('importBatches','importedAt').clear('import_batches_clear'),
    },
    metadata: {
      getCategories: async () => { await refresh(); return [...data!.categories].sort((a,b) => a.name.localeCompare(b.name)); },
      upsertCategory: (category: State['categories'][number]) => table('categories','name').put('categories_upsert','category',category),
      bulkUpsertCategories: (categories: State['categories']) => table('categories','name').put('categories_bulk_upsert','categories',categories),
      clearCategories: () => table('categories','name').clear('categories_clear'),
      getLocations: async () => { await refresh(); return [...data!.locations].sort((a,b) => a.name.localeCompare(b.name)); },
      upsertLocation: (location: State['locations'][number]) => table('locations','name').put('locations_upsert','location',location),
      bulkUpsertLocations: (locations: State['locations']) => table('locations','name').put('locations_bulk_upsert','locations',locations),
      clearLocations: () => table('locations','name').clear('locations_clear'),
      getSettings: async () => { await refresh(); return data!.settings; },
      saveSettings: (settings: State['settings']) => table('settings','id').put('settings_save','settings',settings),
    },
    async runInTransaction<T>(fn: () => Promise<T>): Promise<T> { await refresh(true); batch = []; try { const result = await fn(); const ops = batch; batch = null; if (ops.length) { await request('/api/ops',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ops})}); await refresh(true); notify(); } return result; } catch (error) { batch = null; throw error; } },
    async ensureSeededDefaults() { await refresh(); },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    notifyChange: notify,
  } satisfies IDataStore;
  const events = new EventSource('/api/events');
  events.addEventListener('change', () => { void refresh(true).then(notify); });
  return store;
}
