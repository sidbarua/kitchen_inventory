import { useCallback, useEffect, useState } from 'react';
import type { InventoryItem } from '../types';
import { useServices } from '../services/ServicesContext';
import { requireSupabase } from '../services/database/supabase/client';

const RESTORE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

/** Manager review for inventory records users have soft-deleted. */
export function SupabaseManagerPage() {
  const { store } = useServices();
  const [deleted, setDeleted] = useState<InventoryItem[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try {
      setDeleted((await store.inventory.getAll({ includeDeleted: true })).filter((item) => item.deletedAt !== null));
      setError('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load deleted items.'); }
  }, [store]);
  useEffect(() => { void refresh(); }, [refresh]);

  async function restore(item: InventoryItem) {
    if (!item.deletedAt || Date.now() - new Date(item.deletedAt).getTime() > RESTORE_WINDOW_MS) {
      setError('This item is past the 30-day restore window and cannot be restored.');
      return;
    }
    setBusyId(item.id); setError('');
    try { await store.inventory.upsert({ ...item, deletedAt: null, updatedAt: new Date().toISOString() }); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not restore item.'); }
    finally { setBusyId(null); }
  }
  async function permanentlyDelete(item: InventoryItem) {
    if (!window.confirm(`Permanently delete “${item.name}”? This cannot be undone.`)) return;
    setBusyId(item.id); setError('');
    try {
      const { error: deleteError } = await requireSupabase().from('inventory').delete().eq('id', item.id);
      if (deleteError) throw deleteError;
      store.notifyChange(); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not permanently delete item.'); }
    finally { setBusyId(null); }
  }

  return <div className="space-y-5">
    <header><p className="text-sm font-medium text-[#3D6B52]">Manager</p><h1 className="mt-1 text-2xl font-semibold">Deleted inventory review</h1><p className="mt-1 text-sm text-[#5C665F]">User removals are soft-deleted and can be restored or permanently removed here.</p></header>
    {error && <p role="alert" className="rounded-xl bg-[#FEE2E2] p-3 text-sm text-[#991B1B]">{error}</p>}
    <section className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-5"><h2 className="font-semibold">Items awaiting review ({deleted.length})</h2>{deleted.length === 0 ? <p className="mt-3 text-sm text-[#5C665F]">No soft-deleted inventory items.</p> : <ul className="mt-3 divide-y divide-[#E5E1D8]">{deleted.map((item) => { const deletedAt = item.deletedAt ? new Date(item.deletedAt) : null; const expired = !deletedAt || Date.now() - deletedAt.getTime() > RESTORE_WINDOW_MS; return <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-medium">{item.name}</p><p className="text-xs text-[#5C665F]">Deleted {deletedAt?.toLocaleString() ?? 'date unavailable'} · {expired ? 'Restore window expired' : `Restorable until ${new Date(deletedAt!.getTime() + RESTORE_WINDOW_MS).toLocaleDateString()}`}</p></div><div className="flex gap-2"><button disabled={busyId === item.id || expired} onClick={() => void restore(item)} className="rounded-lg border border-[#E5E1D8] px-3 py-2 text-sm hover:bg-[#F7F5F0] disabled:opacity-50">Restore</button><button disabled={busyId === item.id} onClick={() => void permanentlyDelete(item)} className="rounded-lg bg-[#991B1B] px-3 py-2 text-sm text-white">Permanently delete</button></div></li>; })}</ul>}</section>
  </div>;
}
