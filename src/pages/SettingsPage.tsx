import { DownloadCloud, History, Smartphone } from 'lucide-react';
import { BackupRestorePanel } from '../features/import-export/BackupRestorePanel';
import { MetadataManagerPanel } from '../features/settings/MetadataManagerPanel';
import type { InventoryDataState } from '../hooks/useInventoryData';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { formatLocalDateTime } from '../utils/normalize';

type ThemePreference = 'system' | 'light' | 'dark';

export function SettingsPage({ data, role, themePreference, onThemeChange }: { data: InventoryDataState; role: 'manager' | 'user'; themePreference: ThemePreference; onThemeChange: (theme: ThemePreference) => void }) {
  const { canInstall, isInstalled, triggerInstall } = usePwaInstall();

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-[#1F2923]">
          Settings & Data
        </h2>
        <p className="text-xs text-[#5C665F]">
          Manage backups, customize categories/locations, and
          install the PWA.
        </p>
      </div>

      <section className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-4 flex items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-[#1F2923]">Appearance</h3>
          <p className="mt-0.5 text-xs text-[#5C665F]">Choose light or dark mode, or follow your device setting.</p>
        </div>
        <label className="text-xs font-medium text-[#5C665F]">
          <span className="sr-only">Color theme</span>
          <select value={themePreference} onChange={(event) => onThemeChange(event.target.value as ThemePreference)} className="rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2 text-sm text-[#1F2923]">
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
      </section>

      {/* PWA Install Card */}
      <div className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-[#E8F0EB] p-2.5 text-[#3D6B52]">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#1F2923]">
              Installable Kitchen App (PWA)
            </h3>
            <p className="text-xs text-[#5C665F] mt-0.5">
              {isInstalled
                ? 'Installed on this device. The app shell is cached; live inventory needs an internet connection.'
                : canInstall
                  ? 'Ready to install on your phone or desktop for quick access.'
                  : 'Open in Chrome or Edge over HTTPS and choose “Install app” or “Add to Home screen”.'}
            </p>
          </div>
        </div>
        {canInstall && (
          <button
            type="button"
            onClick={triggerInstall}
            className="inline-flex items-center gap-2 rounded-xl bg-[#3D6B52] px-4 py-2 text-sm font-medium text-white hover:bg-[#325944] shrink-0 cursor-pointer"
          >
            <DownloadCloud className="h-4 w-4" />
            Install App
          </button>
        )}
      </div>

      <BackupRestorePanel settings={data.settings} canRestore={role === 'manager'} />

      <MetadataManagerPanel categories={data.categories} locations={data.locations} />

      {data.importBatches.length > 0 && (
        <div className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#1F2923] flex items-center gap-2">
            <History className="h-4 w-4 text-[#3D6B52]" />
            Import History ({data.importBatches.length})
          </h3>
          <ul className="divide-y divide-[#E5E1D8] text-xs">
            {data.importBatches.map((batch) => (
              <li
                key={batch.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
              >
                <div>
                  <span className="font-medium text-[#1F2923]">{batch.fileName}</span>{' '}
                  <span className="text-[#5C665F]">
                    ({batch.report.successfullyImportedRows}/
                    {batch.report.totalSourceRows} rows from {batch.sheetName})
                  </span>
                </div>
                <span className="text-[#5C665F]">
                  {formatLocalDateTime(batch.importedAt)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
