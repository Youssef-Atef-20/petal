import { Clock, Info } from 'lucide-react';
import { calculateOrderTotals } from '../utils/format';
import { Price } from './Price';

interface OrderSummaryProps {
  subtotal: number;
  giftWrappingSelected: boolean;
  giftWrappingFee: number;
  deliveryFee: number;
  deliveryZoneName?: string;
  productionWindow: string;
  className?: string;
}

/**
 * Always displays full transparent breakdown:
 * subtotal, gift wrapping, delivery fee & zone, total, 50% deposit due now,
 * remainder on delivery, and production window.
 */
export function OrderSummary({
  subtotal,
  giftWrappingSelected,
  giftWrappingFee,
  deliveryFee,
  deliveryZoneName,
  productionWindow,
  className = '',
}: OrderSummaryProps) {
  const totals = calculateOrderTotals({
    subtotal,
    giftWrappingSelected,
    giftWrappingFee,
    deliveryFee,
  });

  return (
    <section
      aria-label="ملخص الطلب"
      className={`rounded-[18px] border border-border bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5 ${className}`}
    >
      <h2 className="mb-4 text-lg font-bold text-ink">ملخص الطلب</h2>

      <dl className="space-y-3 text-sm sm:text-base">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted">قيمة المنتجات</dt>
          <dd className="text-ink">
            <Price amount={totals.subtotal} />
          </dd>
        </div>

        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted">
            تغليف الهدية{' '}
            <span className="text-xs">
              ({giftWrappingSelected ? 'مضاف' : 'غير مضاف'})
            </span>
          </dt>
          <dd className="text-ink">
            <Price amount={totals.giftWrap} />
          </dd>
        </div>

        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted">بطاقة الإهداء والرسالة</dt>
          <dd className="font-semibold text-success">مجانية</dd>
        </div>

        <div className="flex items-start justify-between gap-3">
          <dt className="text-muted">
            التوصيل داخل المنصورة
            <span className="block text-xs text-muted">
              {deliveryZoneName ? `المنطقة: ${deliveryZoneName}` : 'يُحدد بعد اختيار المنطقة'}
            </span>
          </dt>
          <dd className="text-ink">
            {deliveryZoneName ? (
              <Price amount={totals.deliveryFee} />
            ) : (
              <span className="text-sm font-medium text-muted">—</span>
            )}
          </dd>
        </div>

        <div className="border-t border-border pt-3">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-base font-bold text-ink">الإجمالي</dt>
            <dd className="text-lg text-maroon">
              <Price amount={totals.total} />
            </dd>
          </div>
        </div>
      </dl>

      <div className="mt-4 space-y-2.5 rounded-[16px] border border-blush bg-surface-blush p-3.5 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-maroon">عربون ٥٠٪ مطلوب قبل التنفيذ عبر إنستاباي</span>
          <Price amount={totals.deposit} className="text-base text-maroon" />
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-ink">المتبقي عند الاستلام</span>
          <Price amount={totals.remainder} className="text-sm text-ink" />
        </div>
        <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-maroon" aria-hidden="true" />
          <span>
            يُحتسب العربون ٥٠٪ من الإجمالي شامل التوصيل (مقرّبًا لأقرب جنيه). لا يبدأ التصنيع إلا
            بعد تأكيد استلام العربون.
          </span>
        </p>
      </div>

      <p className="mt-3 flex items-center gap-2 text-sm text-muted">
        <Clock className="h-4 w-4 shrink-0 text-maroon" aria-hidden="true" />
        <span>مدة التنفيذ المتوقعة: {productionWindow}</span>
      </p>
    </section>
  );
}
