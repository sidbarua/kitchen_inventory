import {
  Activity,
  DownloadCloud,
  Home,
  Package,
  Settings,
  Server,
  ShoppingCart,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { formatLocalDateTime } from '../utils/normalize';

export type AppTab = 'home' | 'inventory' | 'shopping' | 'activity' | 'settings' | 'manager';

const NAV_ITEMS: ReadonlyArray<{
  id: AppTab;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'inventory', label: 'Inventory', icon: Package },
  { id: 'shopping', label: 'Shopping', icon: ShoppingCart },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function LayoutShell({
  activeTab,
  onSelectTab,
  isOffline,
  canInstall,
  onInstallApp,
  lastBackupAt,
  showManager = false,
  accountEmail,
  onSignOut,
  children,
}: {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  isOffline: boolean;
  canInstall?: boolean;
  onInstallApp?: () => void;
  lastBackupAt?: string | null;
  showManager?: boolean;
  accountEmail?: string;
  onSignOut?: () => void;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#1F2923] md:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 md:border-r md:border-[#E5E1D8] md:bg-[#FFFFFF]">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-[#E5E1D8]">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#3D6B52] text-white">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-[#1F2923]">
              Kitchen Pantry
            </h1>
            <p className="text-xs text-[#5C665F]">Shared kitchen inventory</p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Main navigation">
          {[...NAV_ITEMS, ...(showManager ? [{ id: 'manager' as const, label: 'Manager', icon: Server }] : [])].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E8F0EB] text-[#3D6B52]'
                    : 'text-[#5C665F] hover:bg-[#F7F5F0] hover:text-[#1F2923]'
                }`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-4 py-3 border-t border-[#E5E1D8] text-xs text-[#5C665F] space-y-2">
          {canInstall && onInstallApp && (
            <button
              type="button"
              onClick={onInstallApp}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#3D6B52] px-3 py-2 text-xs font-medium text-white hover:bg-[#325944] cursor-pointer"
            >
              <DownloadCloud className="h-3.5 w-3.5" />
              Install App
            </button>
          )}
          <div className="flex items-center justify-between">
            <span>Backup status</span>
            <span className="font-medium text-[#1F2923]">
              {lastBackupAt ? 'Backed up' : 'Not backed up'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>Last backup</span>
            <span className="font-medium text-[#1F2923] truncate">
              {lastBackupAt ? formatLocalDateTime(lastBackupAt) : 'Never'}
            </span>
          </div>
          {isOffline && (
            <div className="rounded-lg bg-[#FEF3C7] px-2.5 py-1.5 text-[#92400E] font-medium">
              Offline mode active
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-20 flex items-center justify-between px-4 py-3 bg-[#F7F5F0]/95 backdrop-blur border-b border-[#E5E1D8] md:hidden">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#3D6B52] text-white">
              <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-6 w-6" />
            </div>
            <span className="text-base font-semibold tracking-tight">Kitchen Pantry</span>
          </div>
          <div className="flex items-center gap-2">
            {accountEmail && <span className="hidden text-xs text-[#5C665F] sm:inline">{accountEmail}</span>}
            {onSignOut && <button type="button" onClick={onSignOut} className="text-xs font-medium text-[#3D6B52]">Sign out</button>}
            {canInstall && onInstallApp && (
              <button
                type="button"
                onClick={onInstallApp}
                className="inline-flex items-center gap-1 rounded-full bg-[#3D6B52] px-2.5 py-1 text-xs font-medium text-white cursor-pointer"
              >
                <DownloadCloud className="h-3 w-3" />
                Install
              </button>
            )}
            {isOffline && (
              <span className="rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-xs font-medium text-[#92400E]">
                Offline
              </span>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 py-4 pb-24 md:px-8 md:py-6 md:pb-8 max-w-5xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="fixed bottom-0 inset-x-0 z-30 bg-[#FFFFFF]/95 backdrop-blur border-t border-[#E5E1D8] pb-safe md:hidden"
        aria-label="Mobile navigation"
      >
        <div className={`grid ${showManager ? 'grid-cols-6' : 'grid-cols-5'} h-16`}>
          {[...NAV_ITEMS, ...(showManager ? [{ id: 'manager' as const, label: 'Manager', icon: Server }] : [])].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-[#3D6B52]' : 'text-[#5C665F]'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
