import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { LayoutShell, type AppTab } from './components/LayoutShell';
import type { InventoryFilterPreset } from './features/inventory/InventoryListView';
import { useInventoryData } from './hooks/useInventoryData';
import { usePwaInstall } from './hooks/usePwaInstall';
import { ActivityPage } from './pages/ActivityPage';
const HomePage = lazy(() => import('./pages/HomePage').then((module) => ({ default: module.HomePage })));
const InventoryPage = lazy(() => import('./pages/InventoryPage').then((module) => ({ default: module.InventoryPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((module) => ({ default: module.SettingsPage })));
const ShoppingPage = lazy(() => import('./pages/ShoppingPage').then((module) => ({ default: module.ShoppingPage })));
const SupabaseManagerPage = lazy(() => import('./pages/SupabaseManagerPage').then((module) => ({ default: module.SupabaseManagerPage })));
const SupabaseAuthGate = lazy(() => import('./components/SupabaseAuthGate').then((module) => ({ default: module.SupabaseAuthGate })));
import { createAppServices, type AppServices } from './services/appServices';
import { ServicesProvider } from './services/ServicesContext';

type ThemePreference = 'system' | 'light' | 'dark';
const THEME_STORAGE_KEY = 'kitchen-inventory-theme';

function getSavedTheme(): ThemePreference {
  const value = window.localStorage.getItem(THEME_STORAGE_KEY);
  return value === 'light' || value === 'dark' ? value : 'system';
}

function AppShellContent({ role, email, onSignOut }: { role: 'manager' | 'user'; email: string; onSignOut: () => void }) {
  const showManager = role === 'manager';
  const [activeTab, setActiveTab] = useState<AppTab>(() => showManager && window.location.pathname.includes('/manager') ? 'manager' : 'home');
  const [inventoryPreset, setInventoryPreset] =
    useState<InventoryFilterPreset | null>(null);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const [themePreference, setThemePreference] = useState<ThemePreference>(getSavedTheme);

  useEffect(() => {
    const root = document.documentElement;
    const applyTheme = () => {
      const dark = themePreference === 'dark' || (themePreference === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      root.dataset.theme = dark ? 'dark' : 'light';
      root.style.colorScheme = dark ? 'dark' : 'light';
    };
    applyTheme();
    window.localStorage.setItem(THEME_STORAGE_KEY, themePreference);
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [themePreference]);

  const data = useInventoryData();
  const { canInstall, triggerInstall } = usePwaInstall();

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleNavigateInventory = useCallback((preset?: InventoryFilterPreset) => {
    if (preset) {
      setInventoryPreset(preset);
    }
    setActiveTab('inventory');
  }, []);

  const clearPreset = useCallback(() => setInventoryPreset(null), []);

  return (
    <LayoutShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      isOffline={isOffline}
      canInstall={canInstall}
      onInstallApp={triggerInstall}
      lastBackupAt={data.settings?.lastBackupAt ?? null}
      showManager={showManager}
      accountEmail={email}
      onSignOut={onSignOut}
    >
      <Suspense fallback={<div className="p-8 text-center text-sm text-[#5C665F]">Loading page…</div>}>
      {activeTab === 'home' && (
        <HomePage
          data={data}
          onNavigateInventory={handleNavigateInventory}
        />
      )}
      {activeTab === 'inventory' && (
        <InventoryPage
          data={data}
          preset={inventoryPreset}
          onPresetConsumed={clearPreset}
        />
      )}
      {activeTab === 'shopping' && <ShoppingPage data={data} />}
      {activeTab === 'activity' && <ActivityPage />}
      {activeTab === 'settings' && <SettingsPage data={data} role={role} themePreference={themePreference} onThemeChange={setThemePreference} />}
      {activeTab === 'manager' && showManager && <SupabaseManagerPage />}
      </Suspense>
    </LayoutShell>
  );
}

export function App({ services }: { services?: AppServices }) {
  if (typeof window !== 'undefined' && window.location.protocol !== 'file:' && !services) return <Suspense fallback={<div className="p-8 text-center">Loading sign-in…</div>}><SupabaseAuthGate>{(role, email, onSignOut) => <AppShellContent role={role} email={email} onSignOut={onSignOut} />}</SupabaseAuthGate></Suspense>;
  return (
    <ServicesProvider services={services ?? createAppServices()}>
      <AppShellContent role="user" email="Local device" onSignOut={() => undefined} />
    </ServicesProvider>
  );
}

export default App;
