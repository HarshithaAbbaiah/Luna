import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export { cx };

type Variant = 'primary' | 'soft' | 'ghost' | 'outline' | 'danger' | 'lavender';

const variants: Record<Variant, string> = {
  primary: 'bg-rose-600 text-white shadow-[0_6px_16px_-8px_rgb(154_79_93/0.8)] hover:bg-rose-700 active:scale-[0.98]',
  soft: 'bg-rose-100 text-rose-700 hover:bg-rose-200/70 active:scale-[0.98]',
  lavender: 'bg-lavender-100 text-lavender-600 hover:bg-lavender-200/70 active:scale-[0.98]',
  ghost: 'text-ink-soft hover:bg-cream-deep/70',
  outline: 'border border-line bg-surface text-ink hover:border-rose-300 hover:bg-rose-50 active:scale-[0.98]',
  danger: 'bg-[#a3383f] text-white hover:bg-[#8a2e34] active:scale-[0.98]',
};

export function Button({
  variant = 'primary',
  icon,
  size = 'md',
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: IconName; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <button
      type="button"
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-full font-medium transition-all duration-200 disabled:pointer-events-none disabled:opacity-50',
        size === 'sm' && 'h-9 px-3.5 text-sm',
        size === 'md' && 'h-11 px-5 text-[15px]',
        size === 'lg' && 'h-14 px-7 text-base',
        variants[variant],
        className,
      )}
      {...rest}
    >
      {icon && <Icon name={icon} size={size === 'sm' ? 16 : 18} />}
      {children}
    </button>
  );
}

export function IconButton({ icon, label, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx('inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-cream-deep active:scale-95', className)}
      {...rest}
    >
      <Icon name={icon} />
    </button>
  );
}

export function Card({ className, children, as: As = 'section' }: { className?: string; children: ReactNode; as?: 'section' | 'div' | 'article' }) {
  return <As className={cx('card p-5', className)}>{children}</As>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-lg font-semibold text-ink">{children}</h2>
      {action}
    </div>
  );
}

export function EstimateTag({ children = 'Estimate' }: { children?: ReactNode }) {
  return <span className="estimate-tag">{children}</span>;
}

export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <div className={cx('flex items-start justify-between gap-4 py-3', disabled && 'opacity-50')}>
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <span className="block text-[15px] font-medium text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-sm text-muted">{description}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx('relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors duration-200', checked ? 'bg-rose-500' : 'bg-line')}
      >
        <span className={cx('absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform duration-200', checked && 'translate-x-5')} />
      </button>
    </div>
  );
}

export function Chip({ selected, onClick, children, tone = 'rose' }: { selected: boolean; onClick: () => void; children: ReactNode; tone?: 'rose' | 'lavender' }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cx(
        'inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-all duration-200 active:scale-95',
        selected
          ? tone === 'rose'
            ? 'border-rose-500 bg-rose-500 text-white'
            : 'border-lavender-500 bg-lavender-500 text-white'
          : 'border-line bg-white/60 text-ink-soft hover:border-rose-300',
      )}
    >
      {selected && <Icon name="check" size={14} />}
      {children}
    </button>
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink-soft">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      {error && <span className="mt-1 block text-xs font-medium text-[#a3383f]">{error}</span>}
    </label>
  );
}

export function Notice({ tone = 'info', children, icon = 'info' }: { tone?: 'info' | 'warning' | 'error' | 'success'; children: ReactNode; icon?: IconName }) {
  const tones = {
    info: 'bg-lavender-50 text-lavender-600 border-lavender-200',
    warning: 'bg-amber-100 text-amber-700 border-[#ecd5ad]',
    error: 'bg-rose-50 text-[#8a2e34] border-rose-200',
    success: 'bg-sage-100 text-sage-600 border-[#cbdacb]',
  };
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cx('flex gap-2.5 rounded-2xl border px-4 py-3 text-sm', tones[tone])}>
      <Icon name={icon} size={18} className="mt-px shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Accessible modal / bottom sheet built on <dialog>. */
export function Modal({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby={`${title}-title`}
      className="m-0 mt-auto w-full max-w-none bg-transparent p-0 backdrop:bg-ink/30 backdrop:backdrop-blur-[2px] sm:m-auto sm:max-w-md"
    >
      {open && (
        <div className="animate-sheet-up max-h-[90dvh] overflow-y-auto rounded-t-[1.75rem] bg-surface px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-ink sm:rounded-[1.75rem]">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id={`${title}-title`} className="text-xl font-semibold">
              {title}
            </h2>
            <IconButton icon="close" label="Close" onClick={onClose} className="-mr-2" />
          </div>
          {children}
          {footer && <div className="mt-6 flex flex-wrap justify-end gap-2">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-[15px] text-ink-soft">{message}</div>
    </Modal>
  );
}

export function RatingScale({ value, onChange, labels, name }: { value?: number; onChange: (v: number | undefined) => void; labels: [string, string]; name: string }) {
  return (
    <div>
      <div role="radiogroup" aria-label={name} className="grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5].map((n) => {
          const selected = value === n;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${name} ${n} of 5`}
              onClick={() => onChange(selected ? undefined : n)}
              className={cx(
                'flex h-11 items-center justify-center rounded-2xl border text-sm font-semibold transition-all duration-200 active:scale-95',
                selected ? 'border-lavender-500 bg-lavender-500 text-white' : 'border-line bg-white/60 text-ink-soft hover:border-lavender-300',
              )}
            >
              {n}
            </button>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-muted">
        <span>{labels[0]}</span>
        <span>{labels[1]}</span>
      </div>
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full bg-cream-deep p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx('rounded-full px-3.5 py-1.5 text-sm font-medium transition-all', value === o.value ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ icon = 'moon', title, children, action }: { icon?: IconName; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-8 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
        <Icon name={icon} size={22} />
      </div>
      <h3 className="text-lg font-semibold">{title}</h3>
      {children && <p className="mt-1 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
