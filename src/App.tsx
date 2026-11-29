import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { AppShell } from './components/AppShell';
import { Icon } from './components/Icon';
import { ToastProvider } from './components/Toast';
import { Button } from './components/ui';
import { REAL_DB, Repository } from './db/db';
import type { Settings as SettingsT } from './lib/types';
import { CalendarPage } from './pages/CalendarPage';
import { DailyLog } from './pages/DailyLog';
import { Home } from './pages/Home';
import { LockScreen } from './pages/LockScreen';
import { Settings } from './pages/Settings';
import { DataProvider, useData } from './state/DataContext';
import { useRoute } from './state/router';

// Charts library is only loaded when Insights is opened (precached for offline use).
const Insights = lazy(() => import('./pages/Insights').then((m) => ({ default: m.Insights })));

function Splash() {
  return (
    <div className="flex min-h-dvh items-center justify-center" aria-label="Loading Luna">
      <span className="flex h-14 w-14 animate-pulse items-center justify-center rounded-full bg-gradient-to-br from-rose-300 to-lavender-300 text-white">
        <Icon name="moon" size={26} />
      </span>
    </div>
  );
}

/** The PIN always comes from the real database, so demo mode can't bypass the lock. */
function usePinSettings(demo: boolean, settings: SettingsT, ready: boolean) {
  const [realPin, setRealPin] = useState<SettingsT['pin'] | null>(null);
  useEffect(() => {
    if (!ready) return;
    if (!demo) setRealPin(settings.pin);
    else
      void new Repository(REAL_DB)
        .getSettings()
        .then((s) => setRealPin(s.pin))
        .catch(() => setRealPin(undefined));
  }, [demo, settings.pin, ready]);
  return realPin;
}

function Gate() {
  const { ready, loadError, demo, settings, deleteAllData } = useData();
  const route = useRoute();
  const pin = usePinSettings(demo, settings, ready);
  const [locked, setLocked] = useState<boolean>();
  const hiddenAt = useRef<number | null>(null);

  // Decide initial lock state once the PIN is known.
  useEffect(() => {
    if (pin === null) return;
    setLocked((l) => (l === undefined ? !!pin : l && !!pin));
  }, [pin]);

  // Auto-lock after time in the background.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') hiddenAt.current = Date.now();
      else if (pin && hiddenAt.current !== null && settings.autoLockMinutes > 0 && Date.now() - hiddenAt.current >= settings.autoLockMinutes * 60_000) setLocked(true);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [pin, settings.autoLockMinutes]);

  if (!ready || pin === null || locked === undefined) return <Splash />;

  if (loadError) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="text-2xl font-semibold">Luna couldn't start</h1>
        <p className="max-w-sm text-ink-soft">{loadError}</p>
        <Button onClick={() => window.location.reload()}>Try again</Button>
      </div>
    );
  }

  if (locked && pin) {
    return (
      <LockScreen
        pin={pin}
        onUnlock={() => setLocked(false)}
        onReset={async () => {
          await deleteAllData();
          window.location.replace(window.location.pathname);
        }}
      />
    );
  }

  return (
    <AppShell route={route}>
      <div key={route.name + (route.name === 'log' ? route.date ?? '' : '')} className="animate-fade-in">
        {route.name === 'home' && <Home />}
        {route.name === 'calendar' && <CalendarPage />}
        {route.name === 'log' && <DailyLog date={route.date} />}
        {route.name === 'insights' && (
          <Suspense fallback={<div className="py-20 text-center text-sm text-muted">Loading insights…</div>}>
            <Insights />
          </Suspense>
        )}
        {route.name === 'settings' && <Settings />}
      </div>
    </AppShell>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <DataProvider>
        <Gate />
      </DataProvider>
    </ToastProvider>
  );
}
