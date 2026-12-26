import { ShoppingListView } from '../features/shopping/ShoppingListView';
import type { InventoryDataState } from '../hooks/useInventoryData';

export function ShoppingPage({ data }: { data: InventoryDataState }) {
  return (
    <ShoppingListView
      inventoryItems={data.items}
      categories={data.categories}
      locations={data.locations}
    />
  );
}
