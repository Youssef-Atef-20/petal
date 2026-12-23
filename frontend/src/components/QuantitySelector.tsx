import { Minus, Plus } from 'lucide-react';
import { toArabicIndic } from '../utils/format';

interface QuantitySelectorProps {
  value: number;
  min?: number;
  max?: number;
  onChange: (next: number) => void;
  itemName?: string;
  disabled?: boolean;
}

/**
 * Quantity selector with two separate 44x44px minus and plus tap targets
 * (fixing the Figma defect where buttons were too small or merged).
 */
export function QuantitySelector({
  value,
  min = 1,
  max = 10,
  onChange,
  itemName = 'المنتج',
  disabled = false,
}: QuantitySelectorProps) {
  const canDecrease = !disabled && value > min;
  const canIncrease = !disabled && value < max;

  return (
    <div
      className="inline-flex items-center gap-2"
      role="group"
      aria-label={`تعديل كمية ${itemName}`}
    >
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={!canDecrease}
        aria-label={`إنقاص كمية ${itemName}`}
        className="touch-target inline-flex h-11 w-11 items-center justify-center rounded-[16px] border border-border-strong bg-surface text-ink transition-colors hover:border-maroon hover:bg-surface-blush disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Minus className="h-4 w-4" aria-hidden="true" />
      </button>

      <output
        aria-live="polite"
        className="min-w-8 text-center text-base font-bold tabular-nums text-ink"
      >
        {toArabicIndic(value)}
      </output>

      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={!canIncrease}
        aria-label={`زيادة كمية ${itemName}`}
        className="touch-target inline-flex h-11 w-11 items-center justify-center rounded-[16px] border border-border-strong bg-surface text-ink transition-colors hover:border-maroon hover:bg-surface-blush disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
