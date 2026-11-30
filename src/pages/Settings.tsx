import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PageHeader } from '../components/AppShell';
import { Icon, type IconName } from '../components/Icon';
import { PinPad } from '../components/PinPad';
import { useToast } from '../components/Toast';
import { Button, Card, ConfirmDialog, Field, Modal, Notice, Segmented, Toggle } from '../components/ui';
import { todayISO } from '../lib/dates';
import { downloadFile, logsToCSV, periodsToCSV } from '../lib/exportData';
import {
  notificationPermission,
  requestNotificationPermission,
  setBackgroundReminders,
  showTestNotification,
} from '../lib/notify';
import { createPin, verifyPin } from '../lib/pin';
import { BACKUP_INTERVAL_OPTIONS, backupIntervalLabel, daysSinceBackup } from '../lib/backup';
import { formatBytes, getStorageStatus, requestPersistentStorage, type StorageStatus } from '../lib/storage';
import { validateCycleSetting, validatePeriodSetting } from '../lib/validation';
import { useData } from '../state/DataContext';
import { useInstallPrompt } from '../state/install';

function Section({ icon, title, description, children }: { icon: IconName; title: string; description?: string; children: ReactNode }) {
  return (
    <Card className="animate-fade-up">
      <div className="mb-2 flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
          <Icon name={icon} size={19} />
        </span>
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          {description && <p className="text-sm text-muted">{description}</p>}
        </div>
      </div>
      <div className="divide-y divide-line/60">{children}</div>
    </Card>
  );
}

function NumberSetting({ label, hint, value, placeholder, onSave, validate, min, max }: { label: string; hint: string; value?: number; placeholder: string; onSave: (v: number | undefined) => void; validate: (v: string) => number | undefined; min: number; max: number }) {
  const [text, setText] = useState(value?.toString() ?? '');
  const [error, setError] = useState<string>();
  useEffect(() => setText(value?.toString() ?? ''), [value]);
  const commit = () => {
    if (text.trim() === '') {
      setError(undefined);
      if (value !== undefined) onSave(undefined);
      return;
    }
    const v = validate(text);
    if (v === undefined) {
      setError(`Enter a whole number from ${min} to ${max}, or leave empty.`);
      return;
    }
    setError(undefined);
    if (v !== value) onSave(v);
  };
  return (
    <div className="py-3">
      <Field label={label} hint={hint} error={error}>
        <div className="flex items-center gap-2">
          <input
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            className="input max-w-32"
            value={text}
            placeholder={placeholder}
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => e.key === 'Enter' && commit()}
          />
          <span className="text-sm text-muted">days</span>
        </div>
      </Field>
    </div>
  );
}

/** Shows whether the browser has agreed to keep Luna's data, and lets the user ask. */
function StorageRow({ demo, dataVersion }: { demo: boolean; dataVersion: number }) {
  const toast = useToast();
  const [status, setStatus] = useState<StorageStatus>();
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    let alive = true;
    void getStorageStatus().then((s) => alive && setStatus(s));
    return () => {
      alive = false;
    };
  }, [dataVersion]);

  const ask = async () => {
    setAsking(true);
    const ok = await requestPersistentStorage();
    setStatus(await getStorageStatus());
    setAsking(false);
    toast(ok ? 'Storage protected – your browser will keep Luna’s data' : 'Your browser declined for now. Installing Luna usually allows it.', ok ? 'success' : 'info');
  };

  if (!status) return null;
  const usage = status.usage !== undefined && <span className="mt-1 block text-xs opacity-80">Luna is using {formatBytes(status.usage)} on this device.</span>;

  return (
    <div className="py-3">
      {!status.supported ? (
        <Notice tone="warning">This browser can't guarantee it will keep Luna's data. Export backups regularly.</Notice>
      ) : status.persisted ? (
        <Notice tone="success" icon="shield">
          <strong>Storage protected.</strong> Your browser won't clear Luna's data on its own.
          {usage}
        </Notice>
      ) : (
        <div className="flex flex-col gap-3">
          <Notice tone="warning" icon="shield">
            <strong>Storage not yet protected.</strong> If the device runs low on space – or, in Safari, after 7 days without a visit – the browser may delete Luna's data. Installing Luna as an app usually fixes this.
            {usage}
          </Notice>
          <div>
            <Button variant="soft" size="sm" icon="shield" disabled={asking || demo} onClick={() => void ask()}>
              {asking ? 'Asking…' : 'Protect my data'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

type PinFlow ={ step: 'verify' | 'new' | 'confirm'; purpose: 'set' | 'change' | 'remove'; first?: string } | null;

export function Settings() {
  const data = useData();
  const { settings, updateSettings, stats, demo, enterDemo, exitDemo, backupNow, importJSON, deleteAllData, periods, logs } = data;
  const toast = useToast();
  const { canInstall, installed, install } = useInstallPrompt();
  const [permission, setPermission] = useState(notificationPermission);
  const [background, setBackground] = useState<'enabled' | 'disabled' | 'unsupported'>();
  const [pinFlow, setPinFlow] = useState<PinFlow>(null);
  const [pinError, setPinError] = useState<string>();
  const [pinKey, setPinKey] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [pendingImport, setPendingImport] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  const r = settings.reminders;

  const safe = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn();
      if (ok) toast(ok);
    } catch (e) {
      console.error(e);
      toast(e instanceof Error && e.message ? e.message : 'Something went wrong.', 'error');
    }
  };

  const setReminders = (patch: Partial<typeof r>) => safe(() => updateSettings({ reminders: { ...r, ...patch } }));

  const toggleReminders = async (on: boolean) => {
    if (on) {
      const p = await requestNotificationPermission();
      setPermission(p);
      if (p !== 'granted') {
        toast(p === 'unsupported' ? 'This browser does not support notifications.' : 'Notifications are blocked. Allow them in your browser settings.', 'error');
        return;
      }
    }
    await setReminders({ enabled: on });
    if (!demo) setBackground(await setBackgroundReminders(on));
  };

  // PIN flows
  const onPin = async (value: string) => {
    if (!pinFlow) return;
    setPinError(undefined);
    if (pinFlow.step === 'verify') {
      if (settings.pin && (await verifyPin(value, settings.pin))) {
        if (pinFlow.purpose === 'remove') {
          await safe(() => updateSettings({ pin: undefined }), 'PIN lock removed');
          setPinFlow(null);
        } else setPinFlow({ ...pinFlow, step: 'new' });
      } else setPinError('That PIN is not correct.');
    } else if (pinFlow.step === 'new') {
      setPinFlow({ ...pinFlow, step: 'confirm', first: value });
    } else {
      if (value !== pinFlow.first) {
        setPinError("PINs didn't match. Please start again.");
        setPinFlow({ ...pinFlow, step: 'new', first: undefined });
      } else {
        const pin = await createPin(value);
        await safe(() => updateSettings({ pin }), pinFlow.purpose === 'change' ? 'PIN changed' : 'PIN lock is on');
        setPinFlow(null);
      }
    }
    setPinKey((k) => k + 1);
  };

  const exportBackup = () => void safe(backupNow, 'Backup downloaded – keep it somewhere private');
  const lastBackupDays = daysSinceBackup(settings.backup, Date.now());
  const exportCSV = () => {
    const stamp = todayISO();
    downloadFile(`luna-periods-${stamp}.csv`, periodsToCSV(periods), 'text/csv;charset=utf-8');
    downloadFile(`luna-daily-logs-${stamp}.csv`, logsToCSV([...logs.values()]), 'text/csv;charset=utf-8');
    toast('CSV files downloaded');
  };
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return toast('That file is too large to be a Luna backup.', 'error');
    setPendingImport(await file.text());
    if (fileInput.current) fileInput.current.value = '';
  };

  const pinTitle = pinFlow?.step === 'verify' ? 'Enter current PIN' : pinFlow?.step === 'new' ? 'Choose a 4–6 digit PIN' : 'Confirm your PIN';

  return (
    <>
      <PageHeader title="Settings" subtitle="Everything is stored privately on this device." />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="flex flex-col gap-5">
          <Section icon="drop" title="Your cycle" description="Used only until Luna has learned from your own logged cycles.">
            <NumberSetting
              label="Typical cycle length"
              hint={stats.validCycleCount > 0 ? `Luna is using your recorded average (${stats.averageCycleLength} days) instead.` : 'Optional. Leave empty if you’re not sure – Luna will learn it.'}
              value={settings.typicalCycleLength}
              placeholder="e.g. 30"
              min={15}
              max={60}
              validate={validateCycleSetting}
              onSave={(v) => void safe(() => updateSettings({ typicalCycleLength: v }), 'Saved')}
            />
            <NumberSetting
              label="Typical period length"
              hint="Optional. Used to draw predicted periods until you record end dates."
              value={settings.typicalPeriodLength}
              placeholder="e.g. 5"
              min={1}
              max={10}
              validate={validatePeriodSetting}
              onSave={(v) => void safe(() => updateSettings({ typicalPeriodLength: v }), 'Saved')}
            />
            <div className="py-3">
              <Field label="Luteal phase length" hint="Days from ovulation to your next period. Most people are 12–14; only change this if you know yours.">
                <select className="input max-w-32" value={settings.lutealLength} onChange={(e) => void safe(() => updateSettings({ lutealLength: Number(e.target.value) }), 'Saved')}>
                  {Array.from({ length: 10 }, (_, i) => i + 9).map((n) => (
                    <option key={n} value={n}>
                      {n} days
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Toggle label="Show fertility estimates" description="Estimated fertile window and ovulation on the dashboard and calendar." checked={settings.showFertility} onChange={(v) => void safe(() => updateSettings({ showFertility: v }))} />
            <div className="flex items-center justify-between gap-3 py-3">
              <span className="text-[15px] font-medium">Week starts on</span>
              <Segmented<'0' | '1'>
                label="Week starts on"
                value={String(settings.weekStartsOn) as '0' | '1'}
                onChange={(v) => void safe(() => updateSettings({ weekStartsOn: v === '0' ? 0 : 1 }))}
                options={[
                  { value: '1', label: 'Monday' },
                  { value: '0', label: 'Sunday' },
                ]}
              />
            </div>
          </Section>

          <Section icon="bell" title="Reminders" description="Optional, and computed entirely on your device.">
            <Toggle label="Enable reminders" checked={r.enabled && permission === 'granted'} onChange={(v) => void toggleReminders(v)} disabled={permission === 'unsupported'} description={permission === 'denied' ? 'Notifications are blocked in your browser settings.' : permission === 'unsupported' ? 'Not supported in this browser.' : undefined} />
            {r.enabled && permission === 'granted' && (
              <>
                <Toggle label="Upcoming period" checked={r.periodReminder} onChange={(v) => void setReminders({ periodReminder: v })} />
                {r.periodReminder && (
                  <div className="flex items-center justify-between gap-3 py-3">
                    <span className="text-[15px] text-ink-soft">Remind me</span>
                    <select className="input max-w-44" value={r.periodDaysBefore} onChange={(e) => void setReminders({ periodDaysBefore: Number(e.target.value) })}>
                      <option value={0}>On the day</option>
                      {[1, 2, 3, 4, 5, 7].map((n) => (
                        <option key={n} value={n}>
                          {n} {n === 1 ? 'day' : 'days'} before
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {settings.showFertility && <Toggle label="Fertile window starts" checked={r.fertileReminder} onChange={(v) => void setReminders({ fertileReminder: v })} />}
                <Toggle label="Daily log reminder" checked={r.dailyLogReminder} onChange={(v) => void setReminders({ dailyLogReminder: v })} description="Only if you haven't logged that day yet." />
                {r.dailyLogReminder && (
                  <div className="flex items-center justify-between gap-3 py-3">
                    <span className="text-[15px] text-ink-soft">From</span>
                    <select className="input max-w-36" value={r.dailyLogHour} onChange={(e) => void setReminders({ dailyLogHour: Number(e.target.value) })}>
                      {Array.from({ length: 24 }, (_, h) => (
                        <option key={h} value={h}>
                          {new Date(2024, 0, 1, h).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <Toggle label="Discreet notifications" checked={r.discreet} onChange={(v) => void setReminders({ discreet: v })} description='Shows only "You have a new reminder" – nothing about your cycle on the lock screen.' />
                <div className="py-3">
                  <Button variant="outline" size="sm" icon="bell" onClick={() => void safe(showTestNotification)}>
                    Send a test notification
                  </Button>
                </div>
              </>
            )}
            <p className="pt-3 text-xs leading-relaxed text-muted">
              Luna has no server, so reminders appear when you open the app – and in the background on installed apps where the browser supports periodic background sync (e.g. Chrome on Android).
              {background === 'unsupported' && ' Background checks are not available here.'}
              {demo && ' Reminders are paused in demo mode.'}
            </p>
          </Section>
        </div>

        <div className="flex flex-col gap-5">
          <Section icon="lock" title="Privacy & security" description="Luna never uploads your data and contains no analytics or ads.">
            <div className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="text-[15px] font-medium">App PIN lock</p>
                <p className="text-sm text-muted">{settings.pin ? 'On – Luna asks for your PIN when opened.' : 'Off'}</p>
              </div>
              {demo ? (
                <span className="text-sm text-muted">Manage outside demo mode</span>
              ) : settings.pin ? (
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setPinFlow({ step: 'verify', purpose: 'change' })}>
                    Change
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setPinFlow({ step: 'verify', purpose: 'remove' })}>
                    Remove
                  </Button>
                </div>
              ) : (
                <Button variant="soft" size="sm" icon="lock" onClick={() => setPinFlow({ step: 'new', purpose: 'set' })}>
                  Set PIN
                </Button>
              )}
            </div>
            {settings.pin && !demo && (
              <div className="flex items-center justify-between gap-3 py-3">
                <span className="text-[15px] text-ink-soft">Lock again after</span>
                <select className="input max-w-48" value={settings.autoLockMinutes} onChange={(e) => void safe(() => updateSettings({ autoLockMinutes: Number(e.target.value) }))}>
                  <option value={0}>Only when reopened</option>
                  <option value={1}>1 minute in background</option>
                  <option value={5}>5 minutes in background</option>
                  <option value={15}>15 minutes in background</option>
                </select>
              </div>
            )}
            <p className="pt-3 text-xs leading-relaxed text-muted">The PIN is stored only as a salted hash. It locks the app screen; for full protection also keep your device itself locked.</p>
          </Section>

          <Section icon="download" title="Your data" description="Export a copy, restore a backup, or erase everything.">
            <StorageRow demo={demo} dataVersion={periods.length + logs.size} />
            <div className="flex flex-wrap gap-2 py-3">
              <Button variant="outline" size="sm" icon="download" onClick={exportBackup}>
                Backup (JSON)
              </Button>
              <Button variant="outline" size="sm" icon="download" onClick={exportCSV}>
                Export CSV
              </Button>
              <Button variant="outline" size="sm" icon="upload" onClick={() => fileInput.current?.click()} disabled={demo}>
                Import backup
              </Button>
              <input ref={fileInput} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
            </div>
            <p className="pb-3 text-xs text-muted">Exported files are saved to your device only. Keep them somewhere private – they contain your health information.</p>
            {!demo && (
              <div className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-[15px] font-medium">Backup reminders</p>
                  <p className="text-sm text-muted">
                    {settings.backup.lastAt === undefined
                      ? 'You haven’t made a backup yet.'
                      : `Last backup: ${new Date(settings.backup.lastAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} (${
                          lastBackupDays === 0 ? 'today' : lastBackupDays === 1 ? 'yesterday' : `${lastBackupDays} days ago`
                        })`}
                  </p>
                </div>
                <select
                  aria-label="How often to remind you to back up"
                  className="input max-w-44"
                  value={settings.backup.reminderDays}
                  onChange={(e) => void safe(() => updateSettings({ backup: { ...settings.backup, reminderDays: Number(e.target.value) } }), 'Saved')}
                >
                  {BACKUP_INTERVAL_OPTIONS.map((d) => (
                    <option key={d} value={d}>
                      {backupIntervalLabel(d)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="py-3">
              <Button variant="danger" size="sm" icon="trash" onClick={() => setConfirmDelete(true)}>
                Delete all data
              </Button>
            </div>
          </Section>

          <Section icon="sparkle" title="Demo mode" description="Explore Luna with realistic sample data. Your real data is kept separately and untouched.">
            <div className="py-3">
              {demo ? (
                <Button variant="lavender" onClick={() => void safe(exitDemo, 'Demo mode ended')}>
                  Exit demo mode
                </Button>
              ) : (
                <Button variant="lavender" icon="sparkle" onClick={() => void safe(enterDemo, 'Demo mode on – sample data loaded')}>
                  Try demo mode
                </Button>
              )}
            </div>
          </Section>

          <Section icon="install" title="Install Luna" description="Use Luna like a native app, fully offline.">
            <div className="py-3">
              {installed ? (
                <Notice tone="success" icon="check">
                  Luna is installed on this device.
                </Notice>
              ) : canInstall ? (
                <Button icon="install" onClick={() => void install().then((ok) => ok && toast('Luna installed'))}>
                  Install app
                </Button>
              ) : (
                <p className="text-sm text-muted">
                  To install, open your browser menu and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>. On iPhone, use Share → Add to Home Screen.
                </p>
              )}
            </div>
          </Section>

          <Card className="text-sm leading-relaxed text-ink-soft">
            <h2 className="mb-2 text-lg font-semibold text-ink">About Luna</h2>
            <p>Luna stores your periods, logs and settings in your browser's IndexedDB on this device. It makes no network requests with your data, uses no cookies, analytics or ads, and requires no account.</p>
            <p className="mt-2">Predictions are estimates based on your own history. Luna is not a medical device, not a method of contraception, and not a substitute for professional advice.</p>
            <p className="mt-2 text-xs text-muted">Version 1.0.0</p>
          </Card>
        </div>
      </div>

      <Modal
        open={!!pinFlow}
        onClose={() => {
          setPinFlow(null);
          setPinError(undefined);
        }}
        title={pinTitle}
      >
        <div className="pb-2">
          {pinError && (
            <div className="mb-5">
              <Notice tone="error">{pinError}</Notice>
            </div>
          )}
          {pinFlow?.step === 'confirm' && <p className="mb-5 text-center text-sm text-muted">Enter the same PIN again.</p>}
          {pinFlow && <PinPad key={`${pinFlow.step}-${pinKey}`} length={pinFlow.step === 'verify' ? settings.pin?.length : pinFlow.step === 'confirm' ? pinFlow.first?.length : undefined} onSubmit={(v) => void onPin(v)} error={!!pinError} />}
          {pinFlow?.step === 'new' && <p className="mt-6 text-center text-xs text-muted">There is no PIN recovery. If you forget it, the only option is to erase Luna's data.</p>}
        </div>
      </Modal>

      <ConfirmDialog
        open={!!pendingImport}
        title="Replace data with this backup?"
        message="Importing replaces all periods, daily logs and cycle settings currently in Luna. Your PIN stays the same. This can't be undone – export a backup first if unsure."
        confirmLabel="Import"
        onCancel={() => setPendingImport(undefined)}
        onConfirm={() => {
          const raw = pendingImport!;
          setPendingImport(undefined);
          void safe(async () => {
            const res = await importJSON(raw);
            toast(`Imported ${res.periods} periods and ${res.logs} daily logs`);
          });
        }}
      />

      <Modal
        open={confirmDelete}
        onClose={() => {
          setConfirmDelete(false);
          setDeleteText('');
        }}
        title="Delete all data?"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setConfirmDelete(false);
                setDeleteText('');
              }}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={deleteText.trim().toUpperCase() !== 'DELETE'}
              onClick={() =>
                void safe(async () => {
                  await deleteAllData();
                  window.location.replace(window.location.pathname);
                })
              }
            >
              Delete everything
            </Button>
          </>
        }
      >
        <p className="text-[15px] text-ink-soft">This permanently erases every period, log, setting, reminder and your PIN from this device. It cannot be undone.</p>
        <div className="mt-4">
          <Field label='Type "DELETE" to confirm'>
            <input className="input" value={deleteText} onChange={(e) => setDeleteText(e.target.value)} autoComplete="off" />
          </Field>
        </div>
      </Modal>
    </>
  );
}
