import type {
  AdjustQuantityInput,
  CategoryRecord,
  InventoryItem,
  LocationRecord,
  LocationScope,
  NewInventoryItemInput,
  StockTransaction,
  UpdateInventoryItemInput,
} from '../../types';
import { generateUuid } from '../../utils/id';
import { formatQuantityDisplay, normalizeTextKey } from '../../utils/normalize';
import type { IDataStore } from '../database/repositories';
import type { ActivityService } from '../transactions/activityService';

export class InventoryService {
  private readonly store: IDataStore;
  private readonly activityService: ActivityService;

  constructor(store: IDataStore, activityService: ActivityService) {
    this.store = store;
    this.activityService = activityService;
  }

  async listItems(options?: { includeDeleted?: boolean }): Promise<InventoryItem[]> {
    await this.store.ensureSeededDefaults();
    return this.store.inventory.getAll(options);
  }

  async getItemById(id: string): Promise<InventoryItem | undefined> {
    return this.store.inventory.getById(id);
  }

  async listCategories(): Promise<CategoryRecord[]> {
    await this.store.ensureSeededDefaults();
    return this.store.metadata.getCategories();
  }

  async addCategory(name: string): Promise<CategoryRecord> {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new Error('Category name cannot be empty.');
    }
    return this.store.runInTransaction(async () => {
      const existing = await this.store.metadata.getCategories();
      const normalized = normalizeTextKey(trimmed);
      const match = existing.find((c) => normalizeTextKey(c.name) === normalized);
      if (match) {
        return match;
      }
      const created: CategoryRecord = {
        id: generateUuid(),
        name: trimmed,
        isDefault: false,
        createdAt: new Date().toISOString(),
      };
      await this.store.metadata.upsertCategory(created);
      await this.activityService.log({
        entityType: 'metadata',
        entityId: created.id,
        action: 'category_added',
        summary: `Added custom category "${created.name}"`,
      });
      return created;
    });
  }

  async listLocations(): Promise<LocationRecord[]> {
    await this.store.ensureSeededDefaults();
    return this.store.metadata.getLocations();
  }

  async addLocation(name: string, scope: LocationScope = 'both'): Promise<LocationRecord> {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new Error('Location name cannot be empty.');
    }
    return this.store.runInTransaction(async () => {
      const existing = await this.store.metadata.getLocations();
      const normalized = normalizeTextKey(trimmed);
      const match = existing.find((l) => normalizeTextKey(l.name) === normalized);
      if (match) {
        if (match.scope !== 'both' && match.scope !== scope) {
          const upgraded: LocationRecord = { ...match, scope: 'both' };
          await this.store.metadata.upsertLocation(upgraded);
          return upgraded;
        }
        return match;
      }
      const created: LocationRecord = {
        id: generateUuid(),
        name: trimmed,
        scope,
        isDefault: false,
        createdAt: new Date().toISOString(),
      };
      await this.store.metadata.upsertLocation(created);
      await this.activityService.log({
        entityType: 'metadata',
        entityId: created.id,
        action: 'location_added',
        summary: `Added custom location "${created.name}"`,
      });
      return created;
    });
  }

  private async ensureCategoryAndLocations(
    category: string | null | undefined,
    primaryLocation: string | null | undefined,
    secondaryLocation: string | null | undefined,
  ): Promise<{
    resolvedCategory: string | null;
    resolvedPrimary: string | null;
    resolvedSecondary: string | null;
  }> {
    let resolvedCategory: string | null = category?.trim() || null;
    if (resolvedCategory) {
      const categories = await this.store.metadata.getCategories();
      const found = categories.find(
        (c) => normalizeTextKey(c.name) === normalizeTextKey(resolvedCategory),
      );
      if (found) {
        resolvedCategory = found.name;
      } else {
        await this.store.metadata.upsertCategory({
          id: generateUuid(),
          name: resolvedCategory,
          isDefault: false,
          createdAt: new Date().toISOString(),
        });
      }
    }

    const locations = await this.store.metadata.getLocations();
    const resolveLocation = async (
      raw: string | null | undefined,
      scope: LocationScope,
    ): Promise<string | null> => {
      const trimmed = raw?.trim() || null;
      if (!trimmed) return null;
      const found = locations.find(
        (l) => normalizeTextKey(l.name) === normalizeTextKey(trimmed),
      );
      if (found) {
        return found.name;
      }
      const created: LocationRecord = {
        id: generateUuid(),
        name: trimmed,
        scope,
        isDefault: false,
        createdAt: new Date().toISOString(),
      };
      locations.push(created);
      await this.store.metadata.upsertLocation(created);
      return created.name;
    };

    const resolvedPrimary = await resolveLocation(primaryLocation, 'primary');
    const resolvedSecondary = await resolveLocation(secondaryLocation, 'secondary');
    return { resolvedCategory, resolvedPrimary, resolvedSecondary };
  }

  async createItem(input: NewInventoryItemInput): Promise<InventoryItem> {
    const trimmedName = input.name.trim();
    if (!trimmedName) {
      throw new Error('Item name is required.');
    }
    if (
      input.quantity !== null &&
      input.quantity !== undefined &&
      (!Number.isFinite(input.quantity) || input.quantity < 0)
    ) {
      throw new Error('Quantity must be a non-negative number or unspecified.');
    }

    await this.store.ensureSeededDefaults();

    return this.store.runInTransaction(async () => {
      const { resolvedCategory, resolvedPrimary, resolvedSecondary } =
        await this.ensureCategoryAndLocations(
          input.category,
          input.primaryLocation,
          input.secondaryLocation,
        );

      const now = new Date().toISOString();
      const settings = await this.store.metadata.getSettings();
      const item: InventoryItem = {
        id: generateUuid(),
        name: trimmedName,
        category: resolvedCategory,
        quantity: input.quantity ?? null,
        unit: input.unit ?? null,
        originalStatusDescription: input.originalStatusDescription?.trim() || null,
        condition: input.condition ?? 'unspecified',
        primaryLocation: resolvedPrimary,
        secondaryLocation: resolvedSecondary,
        expiryDate: input.expiryDate?.trim() || null,
        minStockThreshold:
          input.minStockThreshold !== undefined && input.minStockThreshold !== null
            ? input.minStockThreshold
            : null,
        notes: input.notes?.trim() ?? '',
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        importRef: null,
        householdId: null,
        syncStatus: 'local_only',
        version: 1,
      };

      await this.store.inventory.upsert(item);

      if (item.quantity !== null) {
        const tx: StockTransaction = {
          id: generateUuid(),
          itemId: item.id,
          itemNameSnapshot: item.name,
          previousQuantity: null,
          newQuantity: item.quantity,
          difference: null,
          previousUnit: null,
          newUnit: item.unit,
          transactionType: 'initial_stock',
          timestamp: now,
          deviceLabel: settings.deviceLabel,
          note: 'Initial quantity set on item creation',
        };
        await this.store.transactions.add(tx);
      }

      await this.activityService.log({
        entityType: 'inventory',
        entityId: item.id,
        action: 'item_added',
        summary: `Added "${item.name}" (${formatQuantityDisplay(item.quantity, item.unit)})`,
        timestamp: now,
        deviceLabel: settings.deviceLabel,
      });

      return item;
    });
  }

  async updateItem(id: string, updates: UpdateInventoryItemInput): Promise<InventoryItem> {
    return this.store.runInTransaction(async () => {
      const existing = await this.store.inventory.getById(id);
      if (!existing || existing.deletedAt !== null) {
        throw new Error('Inventory item not found.');
      }

      const nextName = updates.name !== undefined ? updates.name.trim() : existing.name;
      if (!nextName) {
        throw new Error('Item name cannot be empty.');
      }

      const { resolvedCategory, resolvedPrimary, resolvedSecondary } =
        await this.ensureCategoryAndLocations(
          updates.category !== undefined ? updates.category : existing.category,
          updates.primaryLocation !== undefined
            ? updates.primaryLocation
            : existing.primaryLocation,
          updates.secondaryLocation !== undefined
            ? updates.secondaryLocation
            : existing.secondaryLocation,
        );

      const now = new Date().toISOString();
      const updated: InventoryItem = {
        ...existing,
        name: nextName,
        category: resolvedCategory,
        originalStatusDescription:
          updates.originalStatusDescription !== undefined
            ? updates.originalStatusDescription?.trim() || null
            : existing.originalStatusDescription,
        condition: updates.condition ?? existing.condition,
        primaryLocation: resolvedPrimary,
        secondaryLocation: resolvedSecondary,
        expiryDate:
          updates.expiryDate !== undefined
            ? updates.expiryDate?.trim() || null
            : existing.expiryDate,
        minStockThreshold:
          updates.minStockThreshold !== undefined
            ? updates.minStockThreshold
            : existing.minStockThreshold,
        notes: updates.notes !== undefined ? updates.notes : existing.notes,
        updatedAt: now,
        version: existing.version + 1,
      };

      await this.store.inventory.upsert(updated);
      await this.activityService.log({
        entityType: 'inventory',
        entityId: updated.id,
        action: 'item_edited',
        summary: `Updated details for "${updated.name}"`,
        timestamp: now,
      });

      return updated;
    });
  }

  async adjustQuantity(input: AdjustQuantityInput): Promise<{
    item: InventoryItem;
    transaction: StockTransaction;
  }> {
    if (
      input.newQuantity !== null &&
      (!Number.isFinite(input.newQuantity) || input.newQuantity < 0)
    ) {
      throw new Error('Quantity must be a non-negative number or unspecified.');
    }

    return this.store.runInTransaction(async () => {
      const existing = await this.store.inventory.getById(input.itemId);
      if (!existing || existing.deletedAt !== null) {
        throw new Error('Inventory item not found.');
      }

      const now = new Date().toISOString();
      const settings = await this.store.metadata.getSettings();
      const previousQuantity = existing.quantity;
      const previousUnit = existing.unit;
      const nextUnit = input.newUnit !== undefined ? input.newUnit : existing.unit;
      const difference =
        previousQuantity !== null && input.newQuantity !== null
          ? Number((input.newQuantity - previousQuantity).toFixed(4))
          : null;

      const updated: InventoryItem = {
        ...existing,
        quantity: input.newQuantity,
        unit: nextUnit,
        updatedAt: now,
        version: existing.version + 1,
      };

      const transaction: StockTransaction = {
        id: generateUuid(),
        itemId: existing.id,
        itemNameSnapshot: existing.name,
        previousQuantity,
        newQuantity: input.newQuantity,
        difference,
        previousUnit,
        newUnit: nextUnit,
        transactionType: input.transactionType,
        timestamp: now,
        deviceLabel: settings.deviceLabel,
        note: input.note?.trim() ?? '',
      };

      await this.store.inventory.upsert(updated);
      await this.store.transactions.add(transaction);
      await this.activityService.log({
        entityType: 'inventory',
        entityId: updated.id,
        action: 'quantity_changed',
        summary: `Adjusted "${updated.name}": ${formatQuantityDisplay(
          previousQuantity,
          previousUnit,
        )} -> ${formatQuantityDisplay(input.newQuantity, nextUnit)}`,
        details: {
          transactionType: input.transactionType,
          previousQuantity,
          newQuantity: input.newQuantity,
          difference,
        },
        timestamp: now,
        deviceLabel: settings.deviceLabel,
      });

      return { item: updated, transaction };
    });
  }

  async softDeleteItem(id: string, note?: string): Promise<void> {
    await this.store.runInTransaction(async () => {
      const existing = await this.store.inventory.getById(id);
      if (!existing || existing.deletedAt !== null) {
        return;
      }
      const now = new Date().toISOString();
      const settings = await this.store.metadata.getSettings();
      const deleted: InventoryItem = {
        ...existing,
        deletedAt: now,
        updatedAt: now,
        version: existing.version + 1,
      };
      await this.store.inventory.upsert(deleted);

      if (existing.quantity !== null) {
        await this.store.transactions.add({
          id: generateUuid(),
          itemId: existing.id,
          itemNameSnapshot: existing.name,
          previousQuantity: existing.quantity,
          newQuantity: 0,
          difference: Number((0 - existing.quantity).toFixed(4)),
          previousUnit: existing.unit,
          newUnit: existing.unit,
          transactionType: 'removal',
          timestamp: now,
          deviceLabel: settings.deviceLabel,
          note: note?.trim() || 'Item removed from active inventory',
        });
      }

      await this.activityService.log({
        entityType: 'inventory',
        entityId: existing.id,
        action: 'item_removed',
        summary: `Removed "${existing.name}" from active inventory`,
        timestamp: now,
        deviceLabel: settings.deviceLabel,
      });
    });
  }
}
