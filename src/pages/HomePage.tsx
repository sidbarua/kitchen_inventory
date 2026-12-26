import { DashboardView } from '../features/dashboard/DashboardView';
import type { InventoryFilterPreset } from '../features/inventory/InventoryListView';
import type { InventoryDataState } from '../hooks/useInventoryData';

export function HomePage({
  data,
  onNavigateInventory,
}: {
  data: InventoryDataState;
  onNavigateInventory: (preset?: InventoryFilterPreset) => void;
}) {
  return (
    <DashboardView
      items={data.items}
      categories={data.categories}
      locations={data.locations}
      loading={data.loading}
      onNavigateInventory={onNavigateInventory}
    />
  );
}
