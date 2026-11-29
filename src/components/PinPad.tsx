import { useEffect, useState } from 'react';
import { Icon } from './Icon';
import { cx } from './ui';

/**
 * Numeric PIN entry. With `length` set, submits automatically when that many
 * digits are entered; otherwise shows a confirm key (for choosing a new 4–6 digit PIN).
 */
export function PinPad({
  length,
  onSubmit,
  disabled,
  error,
  resetKey,
}: {
  length?: number;
  onSubmit: (pin: string) => void;
  disabled?: boolean;
  error?: boolean;
  resetKey?: number;
}) {
  const [pin, setPin] = useState('');
  const max = length ?? 6;

  useEffect(() => setPin(''), [resetKey]);

  const press = (d: string) => {
    if (disabled) return;
    setPin((p) => {
      if (p.length >= max) return p;
      const next = p + d;
      if (length && next.length === length) setTimeout(() => onSubmit(next), 80);
      return next;
    });
  };
  const back = () => !disabled && setPin((p) => p.slice(0, -1));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') back();
      else if (e.key === 'Enter' && !length && pin.length >= 4) onSubmit(pin);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const slots = length ?? Math.max(4, pin.length);
  const key = 'flex h-16 w-16 items-center justify-center rounded-full text-2xl font-medium text-ink transition-all duration-150 active:scale-90 active:bg-rose-100 hover:bg-cream-deep disabled:opacity-40 sm:h-[4.5rem] sm:w-[4.5rem]';

  return (
    <div className="flex flex-col items-center">
      <div className={cx('mb-8 flex h-4 gap-3.5', error && 'animate-shake')} aria-live="polite" aria-label={`${pin.length} digits entered`}>
        {Array.from({ length: slots }, (_, i) => (
          <span key={i} className={cx('h-3.5 w-3.5 rounded-full border-2 transition-all duration-150', i < pin.length ? (error ? 'border-[#a3383f] bg-[#a3383f]' : 'scale-110 border-rose-500 bg-rose-500') : 'border-rose-300')} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-x-6 gap-y-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" className={key} disabled={disabled} onClick={() => press(d)}>
            {d}
          </button>
        ))}
        {length ? (
          <span />
        ) : (
          <button type="button" aria-label="Confirm PIN" className={cx(key, 'text-rose-600')} disabled={disabled || pin.length < 4} onClick={() => onSubmit(pin)}>
            <Icon name="check" size={26} />
          </button>
        )}
        <button type="button" className={key} disabled={disabled} onClick={() => press('0')}>
          0
        </button>
        <button type="button" aria-label="Delete digit" className={key} disabled={disabled || pin.length === 0} onClick={back}>
          <Icon name="backspace" size={24} />
        </button>
      </div>
    </div>
  );
}
