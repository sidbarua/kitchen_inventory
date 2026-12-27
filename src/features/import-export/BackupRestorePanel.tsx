import {
  AlertTriangle,
  CheckCircle2,
  Download,
  HardDriveDownload,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import type { BackupValidationSummary } from '../../services/import-export/backupService';
import { useServices } from '../../services/ServicesContext';
import type { AppSettings } from '../../types';
import { formatLocalDateTime } from '../../utils/normalize';

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function BackupRestorePanel({ settings, canRestore }: { settings: AppSettings | null; canRestore: boolean }) {
  const { backup } = useServices();
  const [deviceLabel, setDeviceLabel] = useState(settings?.deviceLabel ?? 'Local Device');

  useEffect(() => {
    if (settings?.deviceLabel) {
      setDeviceLabel(settings.deviceLabel);
    }
  }, [settings?.deviceLabel]);
  const [pendingRestore, setPendingRestore] = useState<BackupValidationSummary | null>(null);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSaveDeviceLabel = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    await backup.updateDeviceLabel(deviceLabel);
    setStatusMessage('Device label saved.');
  };

  const handleExportJson = async () => {
    setError(null);
    setStatusMessage(null);
    setBusy(true);
    try {
      const { json, fileName } = await backup.createJsonBackup();
      triggerDownload(new Blob([json], { type: 'application/json' }), fileName);
      setStatusMessage(`Downloaded full JSON backup (${fileName}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'JSON backup failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectBackupFile = async (e: ChangeEvent<HTMLInputElement>) => {
    if (!canRestore) return;
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setStatusMessage(null);
    setConfirmOverwrite(false);
    try {
      const text = await file.text();
      const summary = backup.validateJsonBackup(text);
      setPendingRestore(summary);
    } catch (err) {
      setPendingRestore(null);
      setError(err instanceof Error ? err.message : 'Invalid backup file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmRestore = async () => {
    if (!canRestore || !pendingRestore || !confirmOverwrite) return;
    setError(null);
    setBusy(true);
    try {
      await backup.restoreFromBackup(pendingRestore.payload);
      setStatusMessage(
        `Restored ${pendingRestore.activeInventoryCount} active items and ${pendingRestore.transactionCount} stock transactions.`,
      );
      setPendingRestore(null);
      setConfirmOverwrite(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup restoration failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#1F2923] flex items-center gap-2">
            <HardDriveDownload className="h-5 w-5 text-[#3D6B52]" />
            Backup, Export & Restore
          </h3>
          <p className="mt-1 text-xs text-[#5C665F]">
            Download a portable JSON copy of your kitchen data.{canRestore ? ' Managers can also restore a previous backup.' : ''}
          </p>
        </div>

        <div className="rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2 text-xs">
          <span className="text-[#5C665F] block">Last JSON Backup</span>
          <span className="font-semibold text-[#1F2923]">
            {formatLocalDateTime(settings?.lastBackupAt ?? null)}
          </span>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#991B1B]/20 bg-[#FEE2E2] p-3 text-xs text-[#991B1B]">
          {error}
        </div>
      )}

      {statusMessage && (
        <div className="rounded-xl border border-[#3D6B52]/25 bg-[#E8F0EB] p-3 text-xs text-[#3D6B52] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={handleExportJson}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-xl bg-[#3D6B52] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#325944] disabled:opacity-50 cursor-pointer"
        >
          <Download className="h-4 w-4" />
          Download Full JSON Backup
        </button>

        {canRestore && (
          <label className="inline-flex items-center gap-2 rounded-xl border border-[#3D6B52]/30 bg-[#E8F0EB] px-4 py-2.5 text-sm font-medium text-[#3D6B52] hover:bg-[#dce8e1] cursor-pointer">
            <Upload className="h-4 w-4" />
            Restore from JSON Backup
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleSelectBackupFile}
              className="sr-only"
            />
          </label>
        )}
      </div>

      {canRestore && pendingRestore && (
        <div className="rounded-xl border border-[#92400E]/30 bg-[#FEF3C7]/60 p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 text-[#92400E] mt-0.5 shrink-0" />
            <div className="text-xs text-[#92400E] space-y-1">
              <p className="font-semibold text-sm">Confirm Destructive Restoration</p>
              <p>
                Backup exported on{' '}
                <span className="font-medium">
                  {formatLocalDateTime(pendingRestore.payload.exportedAt)}
                </span>{' '}
                from <span className="font-medium">{pendingRestore.payload.deviceLabel}</span>
                :
              </p>
              <p>
                {pendingRestore.activeInventoryCount} active items (
                {pendingRestore.inventoryCount} total incl. archived) ·{' '}
                {pendingRestore.transactionCount} stock transactions ·{' '}
                {pendingRestore.shoppingCount} shopping items ·{' '}
                {pendingRestore.activityCount} activity entries
              </p>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-[#92400E] cursor-pointer">
            <input
              type="checkbox"
              checked={confirmOverwrite}
              onChange={(e) => setConfirmOverwrite(e.target.checked)}
            />
            Replace all current local inventory, shopping, and history data with this backup
          </label>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setPendingRestore(null);
                setConfirmOverwrite(false);
              }}
              className="rounded-xl border border-[#E5E1D8] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#5C665F] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!confirmOverwrite || busy}
              onClick={handleConfirmRestore}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#991B1B] px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore Backup Now
            </button>
          </div>
        </div>
      )}

      {/* Device Label Setting */}
      <form
        onSubmit={handleSaveDeviceLabel}
        className="pt-4 border-t border-[#E5E1D8] flex flex-col sm:flex-row sm:items-end gap-2.5"
      >
        <div className="flex-1">
          <label className="block text-xs font-medium text-[#5C665F] mb-1">
            Device / User Label (recorded on stock movements)
          </label>
          <input
            type="text"
            value={deviceLabel}
            onChange={(e) => setDeviceLabel(e.target.value)}
            placeholder="e.g., Pixel Phone or Kitchen Tablet"
            className="w-full rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-4 py-2 text-sm font-medium text-[#1F2923] hover:bg-[#EFECE4] cursor-pointer"
        >
          Save Label
        </button>
      </form>
    </div>
  );
}
