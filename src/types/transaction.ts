import type { InventoryUnit } from './inventory';

export const TRANSACTION_TYPES = [
  'initial_stock',
  'purchase',
  'consumption',
  'manual_adjustment',
  'correction',
  'removal',
] as const;

export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export interface StockTransaction {
  id: string;
  itemId: string;
  itemNameSnapshot: string;
  previousQuantity: number | null;
  newQuantity: number | null;
  difference: number | null;
  previousUnit: InventoryUnit | null;
  newUnit: InventoryUnit | null;
  transactionType: TransactionType;
  timestamp: string;
  deviceLabel: string;
  note: string;
}

export interface AdjustQuantityInput {
  itemId: string;
  newQuantity: number | null;
  newUnit?: InventoryUnit | null;
  transactionType: TransactionType;
  note?: string;
}
