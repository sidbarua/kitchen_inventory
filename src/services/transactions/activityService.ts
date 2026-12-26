import type {
  ActivityAction,
  ActivityEntityType,
  ActivityLogEntry,
  StockTransaction,
} from '../../types';
import { generateUuid } from '../../utils/id';
import type { IDataStore } from '../database/repositories';

export class ActivityService {
  private readonly store: IDataStore;

  constructor(store: IDataStore) {
    this.store = store;
  }

  async log(params: {
    entityType: ActivityEntityType;
    entityId: string | null;
    action: ActivityAction;
    summary: string;
    details?: Record<string, unknown>;
    timestamp?: string;
    deviceLabel?: string;
  }): Promise<ActivityLogEntry> {
    const settings = await this.store.metadata.getSettings();
    const entry: ActivityLogEntry = {
      id: generateUuid(),
      entityType: params.entityType,
      entityId: params.entityId,
      action: params.action,
      summary: params.summary,
      details: params.details,
      timestamp: params.timestamp ?? new Date().toISOString(),
      deviceLabel: params.deviceLabel ?? settings.deviceLabel,
    };
    await this.store.activity.add(entry);
    return entry;
  }

  async getActivityFeed(limit?: number): Promise<ActivityLogEntry[]> {
    return this.store.activity.getAll(limit);
  }

  async getAllTransactions(): Promise<StockTransaction[]> {
    return this.store.transactions.getAll();
  }

  async getTransactionsForItem(itemId: string): Promise<StockTransaction[]> {
    return this.store.transactions.getByItemId(itemId);
  }
}
