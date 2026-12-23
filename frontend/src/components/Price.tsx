import { formatEGP } from '../utils/format';

interface PriceProps {
  amount: number;
  className?: string;
}

export function Price({ amount, className = '' }: PriceProps) {
  return (
    <span className={`font-bold tabular-nums whitespace-nowrap ${className}`}>
      {formatEGP(amount)}
    </span>
  );
}
