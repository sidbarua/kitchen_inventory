import {
  InventoryListView,
  type InventoryFilterPreset,
} from '../features/inventory/InventoryListView';
import type { InventoryDataState } from '../hooks/useInventoryData';

export function InventoryPage({
  data,
  preset,
  onPresetConsumed,
}: {
  data: InventoryDataState;
  preset: InventoryFilterPreset | null;
  onPresetConsumed: () => void;
}) {
  return (
    <InventoryListView
      items={data.items}
      categories={data.categories}
      locations={data.locations}
      preset={preset}
      onPresetConsumed={onPresetConsumed}
    />
  );
}
