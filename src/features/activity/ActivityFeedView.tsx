import { Activity, ArrowLeftRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useStoreRevision } from '../../hooks/useDataRefresh';
import { useServices } from '../../services/ServicesContext';
import type { ActivityEntityType, ActivityLogEntry, StockTransaction } from '../../types';
import {
  formatLocalDateTime,
  formatQuantityDisplay,
  formatTransactionTypeLabel,
} from '../../utils/normalize';

export function ActivityFeedView() {
  const { activity } = useServices();
  const revision = useStoreRevision();
  const [entries, setEntries] = useState<ActivityLogEntry[]>([]);
  const [transactions, setTransactions] = useState<StockTransaction[]>([]);
  const [viewMode, setViewMode] = useState<'feed' | 'transactions'>('feed');
  const [entityFilter, setEntityFilter] = useState<ActivityEntityType | 'all'>('all');

  useEffect(() => {
    let cancelled = false;
    Promise.all([activity.getActivityFeed(), activity.getAllTransactions()]).then(
      ([logs, txs]) => {
        if (!cancelled) {
          setEntries(logs);
          setTransactions(txs);
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [activity, revision]);

  const filteredEntries =
    entityFilter === 'all'
      ? entries
      : entries.filter((e) => e.entityType === entityFilter);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#1F2923]">
            Activity & Stock History
          </h2>
          <p className="text-xs text-[#5C665F]">
            Chronological log using local device timestamps. Preserved even after item
            removal.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[#E5E1D8] bg-[#FFFFFF] p-1">
          <button
            type="button"
            onClick={() => setViewMode('feed')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
              viewMode === 'feed' ? 'bg-[#3D6B52] text-white' : 'text-[#5C665F]'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            Activity Feed
          </button>
          <button
            type="button"
            onClick={() => setViewMode('transactions')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
              viewMode === 'transactions' ? 'bg-[#3D6B52] text-white' : 'text-[#5C665F]'
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Stock Ledger ({transactions.length})
          </button>
        </div>
      </div>

      {viewMode === 'feed' ? (
        <div className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-4 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'inventory', label: 'Inventory' },
                { id: 'shopping', label: 'Shopping' },
                { id: 'import', label: 'Imports' },
                { id: 'backup', label: 'Backups' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setEntityFilter(tab.id)}
                className={`rounded-full px-3 py-1 text-xs font-medium cursor-pointer ${
                  entityFilter === tab.id
                    ? 'bg-[#3D6B52] text-white'
                    : 'bg-[#F7F5F0] text-[#5C665F]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filteredEntries.length === 0 ? (
            <p className="text-xs text-[#5C665F] py-4 text-center">
              No recorded activity yet.
            </p>
          ) : (
            <ul className="divide-y divide-[#E5E1D8]">
              {filteredEntries.map((entry) => (
                <li
                  key={entry.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs"
                >
                  <div>
                    <p className="font-medium text-[#1F2923]">{entry.summary}</p>
                    <p className="text-[#5C665F] mt-0.5 capitalize">
                      {entry.entityType} · {entry.action.replace(/_/g, ' ')}
                    </p>
                  </div>
                  <div className="text-[#5C665F] sm:text-right shrink-0">
                    <p>{formatLocalDateTime(entry.timestamp)}</p>
                    <p className="text-[11px]">{entry.deviceLabel}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-4">
          {transactions.length === 0 ? (
            <p className="text-xs text-[#5C665F] py-4 text-center">
              No quantity adjustments recorded yet.
            </p>
          ) : (
            <ul className="divide-y divide-[#E5E1D8]">
              {transactions.map((tx) => (
                <li
                  key={tx.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#1F2923]">
                      {tx.itemNameSnapshot}{' '}
                      <span className="font-normal text-[#3D6B52]">
                        ({formatTransactionTypeLabel(tx.transactionType)})
                      </span>
                    </p>
                    <p className="text-[#5C665F] mt-0.5">
                      {formatQuantityDisplay(tx.previousQuantity, tx.previousUnit)} →{' '}
                      {formatQuantityDisplay(tx.newQuantity, tx.newUnit)}
                      {tx.difference !== null && (
                        <span>
                          {' '}
                          ({tx.difference >= 0 ? `+${tx.difference}` : tx.difference})
                        </span>
                      )}
                      {tx.note ? ` · ${tx.note}` : ''}
                    </p>
                  </div>
                  <div className="text-[#5C665F] sm:text-right shrink-0">
                    <p>{formatLocalDateTime(tx.timestamp)}</p>
                    <p className="text-[11px]">{tx.deviceLabel}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
