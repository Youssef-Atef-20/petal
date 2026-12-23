export interface FilterChipOption<T extends string = string> {
  value: T;
  label: string;
  count?: number;
}

interface FilterChipsProps<T extends string> {
  options: FilterChipOption<T>[];
  selected: T;
  onSelect: (value: T) => void;
  ariaLabel: string;
  className?: string;
}

export function FilterChips<T extends string>({
  options,
  selected,
  onSelect,
  ariaLabel,
  className = '',
}: FilterChipsProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`flex flex-wrap gap-2 ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === selected;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(opt.value)}
            className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors ${
              active
                ? 'border-maroon bg-maroon text-white shadow-xs'
                : 'border-border bg-surface text-ink hover:border-maroon/50 hover:bg-surface-blush'
            }`}
          >
            <span>{opt.label}</span>
            {typeof opt.count === 'number' && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-xs ${
                  active ? 'bg-white/20 text-white' : 'bg-surface-warm text-muted'
                }`}
              >
                {opt.count.toLocaleString('ar-EG')}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
