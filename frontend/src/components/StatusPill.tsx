import { AlertCircle, CheckCircle2, Clock, Info, XCircle } from 'lucide-react';
import { ORDER_STATUS_META, type OrderStatus } from '../data/seed';

export type PillTone = 'neutral' | 'info' | 'warning' | 'success' | 'danger';

const TONE_CLASSES: Record<PillTone, string> = {
  neutral: 'bg-surface-warm text-ink border-border',
  info: 'bg-info-bg text-info border-info/20',
  warning: 'bg-warning-bg text-warning border-warning/25',
  success: 'bg-success-bg text-success border-success/20',
  danger: 'bg-danger-bg text-danger border-danger/25',
};

function ToneIcon({ tone }: { tone: PillTone }) {
  const cls = 'h-3.5 w-3.5 shrink-0';
  switch (tone) {
    case 'success':
      return <CheckCircle2 className={cls} aria-hidden="true" />;
    case 'warning':
      return <Clock className={cls} aria-hidden="true" />;
    case 'danger':
      return <XCircle className={cls} aria-hidden="true" />;
    case 'info':
      return <Info className={cls} aria-hidden="true" />;
    default:
      return <AlertCircle className={cls} aria-hidden="true" />;
  }
}

interface StatusPillProps {
  label?: string;
  tone?: PillTone;
  status?: OrderStatus;
  className?: string;
}

export function StatusPill({ label, tone, status, className = '' }: StatusPillProps) {
  const resolved = status ? ORDER_STATUS_META[status] : { label: label ?? '', tone: tone ?? 'neutral' };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold leading-none whitespace-nowrap ${TONE_CLASSES[resolved.tone]} ${className}`}
    >
      <ToneIcon tone={resolved.tone} />
      <span>{resolved.label}</span>
    </span>
  );
}
