import { Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface CopyOrderCodeProps {
  orderCode: string;
  variant?: 'prominent' | 'compact';
  className?: string;
}

/**
 * Displays an order code with a one-tap copy button (min 44px target),
 * polite screen-reader announcement, and a readonly selectable input fallback
 * if navigator.clipboard is unavailable or denied.
 */
export function CopyOrderCode({
  orderCode,
  variant = 'compact',
  className = '',
}: CopyOrderCodeProps) {
  const cleanCode = orderCode.trim();
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (status === 'manual' && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [status]);

  const scheduleReset = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setStatus('idle');
    }, 3000);
  };

  const handleCopy = async () => {
    if (!cleanCode) return;

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(cleanCode);
        setStatus('copied');
        scheduleReset();
        return;
      }
    } catch {
      // Fall through to manual/legacy fallback
    }

    // Legacy fallback via temporary selection or manual readonly input
    setStatus('manual');
    window.setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.select();
        try {
          const ok = document.execCommand('copy');
          if (ok) {
            setStatus('copied');
            scheduleReset();
          }
        } catch {
          // Keep manual readonly input visible and selected
        }
      }
    }, 0);
  };

  const isProminent = variant === 'prominent';

  return (
    <div className={`inline-flex flex-col gap-2 ${isProminent ? 'items-center' : 'items-start'} ${className}`}>
      <div
        className={`inline-flex flex-wrap items-center gap-2 ${isProminent ? 'justify-center' : 'justify-start'}`}
      >
        {status === 'manual' ? (
          <input
            ref={inputRef}
            type="text"
            readOnly
            dir="ltr"
            value={cleanCode}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="رقم الطلب للنسخ اليدوي"
            className={`min-h-11 rounded-[14px] border border-maroon bg-cream px-4 py-1.5 text-center font-extrabold tracking-wide text-maroon ${
              isProminent ? 'w-44 text-xl' : 'w-36 text-base'
            }`}
          />
        ) : (
          <span
            dir="ltr"
            className={
              isProminent
                ? 'inline-flex min-h-11 items-center rounded-[14px] border border-border-strong bg-cream px-5 py-2 text-xl font-extrabold tracking-wide text-maroon'
                : 'inline-flex min-h-11 items-center text-base font-extrabold tracking-wide text-maroon'
            }
          >
            {cleanCode}
          </span>
        )}

        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label="نسخ رقم الطلب"
          className={`touch-target inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] border px-3.5 text-sm font-bold transition-colors ${
            status === 'copied'
              ? 'border-success bg-success-bg text-success'
              : 'border-border-strong bg-surface text-maroon hover:border-maroon hover:bg-surface-blush'
          }`}
        >
          {status === 'copied' ? (
            <>
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>تم نسخ رقم الطلب</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>نسخ رقم الطلب</span>
            </>
          )}
        </button>
      </div>

      <p
        role="status"
        aria-live="polite"
        className={`text-xs font-medium ${
          status === 'manual'
            ? 'text-warning'
            : status === 'copied'
              ? 'text-success'
              : 'sr-only'
        }`}
      >
        {status === 'copied'
          ? 'تم نسخ رقم الطلب'
          : status === 'manual'
            ? 'تعذر النسخ التلقائي، تم تحديد الرقم للنسخ يدويا'
            : ''}
      </p>
    </div>
  );
}
