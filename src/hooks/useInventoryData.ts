import { useEffect, useState } from 'react';
import { useServices } from '../services/ServicesContext';
import type {
  AppSettings,
  CategoryRecord,
  ImportBatch,
  InventoryItem,
  LocationRecord,
} from '../types';
import { useStoreRevision } from './useDataRefresh';

export interface InventoryDataState {
  items: InventoryItem[];
  categories: CategoryRecord[];
  locations: LocationRecord[];
  settings: AppSettings | null;
  importBatches: ImportBatch[];
  loading: boolean;
}

export function useInventoryData(): InventoryDataState {
  const { inventory, store } = useServices();
  const revision = useStoreRevision();
  const [state, setState] = useState<InventoryDataState>({
    items: [],
    categories: [],
    locations: [],
    settings: null,
    importBatches: [],
    loading: true,
  });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [items, categories, locations, settings, importBatches] =
        await Promise.all([
          inventory.listItems(),
          inventory.listCategories(),
          inventory.listLocations(),
          store.metadata.getSettings(),
          store.importBatches.getAll(),
        ]);
      if (!cancelled) {
        setState({
          items,
          categories,
          locations,
          settings,
          importBatches,
          loading: false,
        });
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [inventory, store, revision]);

  return state;
}
