import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { cx } from './ui';
import { href, type Route } from '../state/router';
import { useData } from '../state/DataContext';

const NAV: { route: Route; label: string; icon: IconName }[] = [
  { route: { name: 'home' }, label: 'Home', icon: 'home' },
  { route: { name: 'calendar' }, label: 'Calendar', icon: 'calendar' },
  { route: { name: 'log' }, label: 'Daily Log', icon: 'log' },
  { route: { name: 'insights' }, label: 'Insights', icon: 'insights' },
  { route: { name: 'settings' }, label: 'Settings', icon: 'settings' },
];

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-rose-300 to-lavender-300 text-white shadow-sm">
        <Icon name="moon" size={18} />
      </span>
      <span className="font-display text-2xl font-semibold tracking-tight text-ink">Luna</span>
    </div>
  );
}

export function AppShell({ route, children }: { route: Route; children: ReactNode }) {
  const { demo, exitDemo } = useData();
  return (
    <div className="min-h-dvh lg:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line/70 px-5 py-7 lg:flex">
        <Logo />
        <nav aria-label="Main" className="mt-10 flex flex-col gap-1">
          {NAV.map((n) => {
            const active = n.route.name === route.name;
            return (
              <a
                key={n.label}
                href={href(n.route)}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'flex items-center gap-3 rounded-2xl px-4 py-3 text-[15px] font-medium transition-colors',
                  active ? 'bg-rose-100 text-rose-700' : 'text-ink-soft hover:bg-cream-deep',
                )}
              >
                <Icon name={n.icon} />
                {n.label}
              </a>
            );
          })}
        </nav>
        <div className="mt-auto rounded-2xl bg-lavender-50 p-4 text-xs leading-relaxed text-lavender-600">
          <Icon name="shield" size={16} className="mb-1.5" />
          Your data is stored only on this device. Nothing is uploaded.
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {demo && (
          <div className="sticky top-0 z-30 flex items-center justify-center gap-3 bg-lavender-600 px-4 py-2 text-sm text-white">
            <span>
              <strong>Demo mode</strong> · sample data only
            </span>
            <button type="button" onClick={() => void exitDemo()} className="rounded-full bg-white/20 px-3 py-0.5 font-medium hover:bg-white/30">
              Exit demo
            </button>
          </div>
        )}
        <header className="flex items-center justify-between px-5 pt-[max(1.25rem,env(safe-area-inset-top))] lg:hidden">
          <Logo />
        </header>
        <main className="mx-auto w-full max-w-5xl px-4 pt-5 pb-32 sm:px-6 lg:px-10 lg:pt-10 lg:pb-16">{children}</main>
      </div>

      {/* Mobile / tablet bottom nav */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line/70 bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden"
      >
        <div className="mx-auto grid max-w-xl grid-cols-5">
          {NAV.map((n) => {
            const active = n.route.name === route.name;
            return (
              <a
                key={n.label}
                href={href(n.route)}
                aria-current={active ? 'page' : undefined}
                className={cx('flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors', active ? 'text-rose-600' : 'text-muted')}
              >
                <span className={cx('flex h-8 w-14 items-center justify-center rounded-full transition-colors', active && 'bg-rose-100')}>
                  <Icon name={n.icon} size={21} />
                </span>
                {n.label}
              </a>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[1.9rem] leading-tight font-semibold text-ink sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1 text-[15px] text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
