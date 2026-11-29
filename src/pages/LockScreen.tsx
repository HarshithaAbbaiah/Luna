import { useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { PinPad } from '../components/PinPad';
import { Button, ConfirmDialog } from '../components/ui';
import { lockoutSeconds, verifyPin } from '../lib/pin';
import type { PinSettings } from '../lib/types';

const ATTEMPTS_KEY = 'luna:pin-failures';

function readFailures(): { count: number; until: number } {
  try {
    const v = JSON.parse(sessionStorage.getItem(ATTEMPTS_KEY) ?? '') as { count: number; until: number };
    return typeof v.count === 'number' ? v : { count: 0, until: 0 };
  } catch {
    return { count: 0, until: 0 };
  }
}

export function LockScreen({ pin, onUnlock, onReset }: { pin: PinSettings; onUnlock: () => void; onReset: () => Promise<void> }) {
  const [failures, setFailures] = useState(readFailures);
  const [error, setError] = useState(false);
  const [checking, setChecking] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [confirmReset, setConfirmReset] = useState(false);
  const locked = failures.until > now;

  useEffect(() => {
    if (!locked) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [locked]);

  const submit = async (value: string) => {
    if (locked || checking || error) return;
    setChecking(true);
    const ok = await verifyPin(value, pin);
    setChecking(false);
    if (ok) {
      sessionStorage.removeItem(ATTEMPTS_KEY);
      onUnlock();
      return;
    }
    const count = failures.count + 1;
    const next = { count, until: Date.now() + lockoutSeconds(count) * 1000 };
    setFailures(next);
    setNow(Date.now());
    sessionStorage.setItem(ATTEMPTS_KEY, JSON.stringify(next));
    setError(true);
    setTimeout(() => {
      setError(false);
      setResetKey((k) => k + 1);
    }, 450);
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-gradient-to-b from-rose-50 via-cream to-lavender-50 px-6 py-10">
      <span className="mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-surface text-rose-500 shadow-sm">
        <Icon name="lock" size={24} />
      </span>
      <h1 className="text-3xl font-semibold">Welcome back</h1>
      <p className="mt-1 mb-10 text-sm text-muted" aria-live="polite">
        {locked ? `Too many attempts. Try again in ${Math.ceil((failures.until - now) / 1000)}s.` : 'Enter your PIN to open Luna'}
      </p>
      <PinPad length={pin.length} onSubmit={(v) => void submit(v)} disabled={locked || checking || error} error={error} resetKey={resetKey} />
      <Button variant="ghost" size="sm" className="mt-10" onClick={() => setConfirmReset(true)}>
        Forgot PIN?
      </Button>
      <ConfirmDialog
        open={confirmReset}
        title="Reset Luna?"
        message={
          <>
            For your privacy, a forgotten PIN can't be recovered. The only way back in is to <strong>permanently erase all data</strong> stored by Luna on this device. If you have an exported backup, you can import it afterwards.
          </>
        }
        confirmLabel="Erase everything"
        danger
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => void onReset()}
      />
    </div>
  );
}
