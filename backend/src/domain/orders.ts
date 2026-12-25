import { randomBytes } from 'node:crypto';

export const ORDER_STATUSES = [
  'pending_confirmation',
  'awaiting_deposit',
  'deposit_confirmed',
  'in_production',
  'ready',
  'out_for_delivery',
  'delivered',
  'cancelled',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_confirmation: 'بانتظار التأكيد',
  awaiting_deposit: 'بانتظار العربون',
  deposit_confirmed: 'تم تأكيد العربون',
  in_production: 'قيد التنفيذ',
  ready: 'جاهز للتوصيل',
  out_for_delivery: 'خرج للتوصيل',
  delivered: 'تم التسليم',
  cancelled: 'ملغي',
};

/**
 * Strict server-side order state machine.
 * Cancellation is handled via explicit check (allowed before production with full refund;
 * allowed after production starts with non-refundable deposit).
 */
export const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending_confirmation: ['awaiting_deposit', 'cancelled'],
  awaiting_deposit: ['deposit_confirmed', 'cancelled'],
  deposit_confirmed: ['in_production', 'cancelled'],
  in_production: ['ready', 'cancelled'],
  ready: ['out_for_delivery', 'cancelled'],
  out_for_delivery: ['delivered', 'ready'],
  delivered: [],
  cancelled: [],
};

export interface TransitionCheckResult {
  allowed: boolean;
  reason?: string;
  setsProductionStartedAt?: boolean;
  depositRefundable?: boolean;
}

export function checkOrderTransition(params: {
  from: OrderStatus;
  to: OrderStatus;
  depositPaid: number;
  depositDue: number;
  productionStartedAt: Date | null;
}): TransitionCheckResult {
  const { from, to, depositPaid, depositDue, productionStartedAt } = params;

  if (from === to) {
    return {
      allowed: false,
      reason: 'الطلب موجود بالفعل في هذه الحالة.',
    };
  }

  const allowedNext = ALLOWED_TRANSITIONS[from];
  if (!allowedNext.includes(to)) {
    return {
      allowed: false,
      reason: `لا يمكن نقل الطلب من "${ORDER_STATUS_LABELS[from]}" إلى "${ORDER_STATUS_LABELS[to]}".`,
    };
  }

  // Enforce 50% deposit before confirming deposit or starting production
  if (to === 'deposit_confirmed' && depositPaid < depositDue) {
    return {
      allowed: false,
      reason: 'لا يمكن تأكيد العربون قبل تسجيل استلام مبلغ العربون المطلوب كاملا.',
    };
  }

  if (to === 'in_production') {
    if (depositPaid < depositDue) {
      return {
        allowed: false,
        reason: 'لا يمكن بدء التنفيذ قبل تأكيد استلام عربون ٥٠٪ عبر إنستاباي.',
      };
    }
    return {
      allowed: true,
      setsProductionStartedAt: productionStartedAt === null,
    };
  }

  if (to === 'cancelled') {
    const beforeProduction = productionStartedAt === null;
    return {
      allowed: true,
      depositRefundable: beforeProduction,
    };
  }

  return { allowed: true };
}

/**
 * Calculates refund eligibility based on whether production has started.
 */
export function calculateCancellationRefund(params: {
  depositPaid: number;
  productionStartedAt: Date | null;
}): { refundable: boolean; refundAmount: number; note: string } {
  if (params.productionStartedAt === null) {
    return {
      refundable: true,
      refundAmount: Math.max(0, Math.round(params.depositPaid)),
      note: 'الإلغاء قبل بدء التنفيذ: يحق للعميل استرداد العربون كاملا.',
    };
  }
  return {
    refundable: false,
    refundAmount: 0,
    note: 'الإلغاء بعد بدء التنفيذ: العربون غير قابل للاسترداد وفق السياسة المعتمدة.',
  };
}

/**
 * Canonical server-side money calculation (in integer EGP piastres-free rounding).
 * Rule: deposit = 50% of (subtotal + giftWrap + deliveryFee), rounded up to nearest EGP.
 */
export function calculateOrderMoney(params: {
  items: Array<{ unitPrice: number; quantity: number }>;
  giftWrapping: boolean;
  giftWrappingFee: number;
  deliveryFee: number;
}) {
  const subtotal = params.items.reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.unitPrice)) * Math.max(0, Math.floor(item.quantity)),
    0,
  );
  const giftWrapFee = params.giftWrapping ? Math.max(0, Math.round(params.giftWrappingFee)) : 0;
  const deliveryFee = Math.max(0, Math.round(params.deliveryFee));
  const total = subtotal + giftWrapFee + deliveryFee;
  const depositDue = Math.ceil(total * 0.5);
  const remainderDue = total - depositDue;

  return {
    subtotal,
    giftWrapFee,
    deliveryFee,
    total,
    depositDue,
    remainderDue,
  };
}

export function normalizeEgyptianPhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (digits.startsWith('20') && digits.length === 12) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export function isValidEgyptianMobile(input: string): boolean {
  return /^01[0125]\d{8}$/.test(normalizeEgyptianPhone(input));
}

/**
 * Generates a hard-to-guess non-sequential order code (e.g. PTL-7K4M92).
 */
export function generateOrderCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    const b = bytes[i] ?? 0;
    suffix += alphabet[b % alphabet.length];
  }
  return `PTL-${suffix}`;
}

export function generateCustomRequestCode(): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const bytes = randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    const b = bytes[i] ?? 0;
    suffix += alphabet[b % alphabet.length];
  }
  return `PTL-C-${suffix}`;
}

export function formatEGPArabic(amount: number): string {
  const formatted = new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 0 }).format(
    Math.round(amount),
  );
  return `${formatted} ج.م.`;
}

export function buildWhatsappSummaryUrl(params: {
  whatsappNumber: string;
  orderCode: string;
  zoneName: string;
  total: number;
  depositDue: number;
}): string {
  const cleanNumber = params.whatsappNumber.replace(/\D/g, '');
  const message = [
    `مرحبا Petal، طلب تأكيد الطلب رقم ${params.orderCode}`,
    `منطقة التوصيل: ${params.zoneName}`,
    `الإجمالي: ${formatEGPArabic(params.total)}`,
    `العربون (٥٠٪ عبر إنستاباي): ${formatEGPArabic(params.depositDue)}`,
  ].join('\n');

  if (!cleanNumber) {
    return `https://wa.me/?text=${encodeURIComponent(message)}`;
  }
  return `https://wa.me/${cleanNumber}?text=${encodeURIComponent(message)}`;
}
