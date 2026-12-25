import { PackageSearch } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiError, apiFetch } from '../api/client';
import { CopyOrderCode } from '../components/CopyOrderCode';
import { FormField } from '../components/FormField';
import { InstapayPayButton } from '../components/InstapayPayButton';
import { Price } from '../components/Price';
import { StatusPill } from '../components/StatusPill';
import { WhatsAppContactButton } from '../components/WhatsAppContactButton';
import { orderStatusTone } from '../utils/orderStatus';
import { fieldInputClass, isValidEgyptianMobile } from '../utils/format';

interface TrackedOrder {
  orderCode: string;
  status: string;
  statusLabel: string;
  zoneName: string;
  items: Array<{ productName: string; quantity: number }>;
  subtotal: number;
  giftWrapFee: number;
  deliveryFee: number;
  total: number;
  depositDue: number;
  depositPaid: number;
  remainder: number;
  timeline: Array<{ status: string; label: string; at: string }>;
}

export function OrderTrackingPage() {
  const [orderCode, setOrderCode] = useState('');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<{ orderCode?: string; phone?: string }>({});
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<TrackedOrder | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setApiError(null);
    setResult(null);

    const nextErrors: { orderCode?: string; phone?: string } = {};
    if (orderCode.trim().length < 4) {
      nextErrors.orderCode = 'يرجى إدخال رقم الطلب الذي ظهر بعد إرسال الطلب.';
    }
    if (!isValidEgyptianMobile(phone)) {
      nextErrors.phone = 'يرجى إدخال رقم الموبايل المستخدم وقت الطلب.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setLoading(true);
    try {
      const data = await apiFetch<{ order: TrackedOrder }>('/api/orders/track', {
        method: 'POST',
        body: JSON.stringify({
          orderCode: orderCode.trim().toUpperCase(),
          mobile: phone.trim(),
        }),
      });
      setResult(data.order);
    } catch (err) {
      setApiError(
        err instanceof ApiError
          ? err.message
          : 'تعذر البحث عن الطلب حاليا، حاول مرة أخرى بعد قليل.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-6 space-y-2 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-surface-blush text-maroon">
          <PackageSearch className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="text-3xl font-extrabold text-ink">تتبع الطلب</h1>
        <p className="text-sm text-muted sm:text-base">
          متابعة حالة الطلب برقم الطلب ورقم الموبايل دون الحاجة إلى إنشاء حساب.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-4 rounded-[18px] border border-border bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
      >
        <FormField id="track-order" label="رقم الطلب" required error={errors.orderCode}>
          <input
            id="track-order"
            type="text"
            value={orderCode}
            onChange={(e) => {
              setOrderCode(e.target.value);
              if (errors.orderCode) setErrors((p) => ({ ...p, orderCode: undefined }));
            }}
            placeholder="رقم الطلب"
            className={`${fieldInputClass(Boolean(errors.orderCode))} text-start uppercase`}
          />
        </FormField>

        <FormField id="track-phone" label="رقم الموبايل" required error={errors.phone}>
          <input
            id="track-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            dir="ltr"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              if (errors.phone) setErrors((p) => ({ ...p, phone: undefined }));
            }}
            placeholder="رقم الموبايل المستخدم في الطلب"
            className={`${fieldInputClass(Boolean(errors.phone))} text-start`}
          />
        </FormField>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-[16px] bg-maroon px-6 text-base font-bold text-white hover:bg-maroon-dark disabled:opacity-60"
        >
          {loading ? 'جار البحث...' : 'عرض حالة الطلب'}
        </button>
      </form>

      {apiError && (
        <div
          role="alert"
          className="mt-5 rounded-[16px] border border-danger/25 bg-danger-bg p-4 text-sm font-medium text-danger"
        >
          {apiError}
        </div>
      )}

      {result && (
        <section
          aria-live="polite"
          className="mt-5 space-y-4 rounded-[18px] border border-border bg-surface p-5 shadow-[var(--shadow-card)]"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs text-muted">رقم الطلب</p>
              <CopyOrderCode orderCode={result.orderCode} variant="compact" />
            </div>
            <StatusPill
              label={result.statusLabel}
              tone={orderStatusTone(result.status)}
            />
          </div>

          <div className="space-y-2 border-t border-border pt-3 text-sm">
            <ul className="space-y-1 text-ink">
              {result.items.map((item, idx) => (
                <li key={`${item.productName}-${idx}`}>
                  {item.productName} × {item.quantity.toLocaleString('ar-EG')}
                </li>
              ))}
            </ul>
            <p className="text-ink">
              <span className="text-muted">المنطقة: </span>
              {result.zoneName}
            </p>
            <div className="flex items-center justify-between">
              <span className="text-muted">الإجمالي</span>
              <Price amount={result.total} className="text-ink" />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">العربون المطلوب عبر إنستاباي</span>
              <Price amount={result.depositDue} className="text-ink" />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">العربون المدفوع</span>
              <Price amount={result.depositPaid} className="text-success" />
            </div>
            <div className="flex items-center justify-between border-t border-border pt-2">
              <span className="font-semibold text-ink">المتبقي عند الاستلام</span>
              <Price amount={result.remainder} className="text-maroon" />
            </div>
          </div>

          {(result.status === 'pending_confirmation' || result.status === 'awaiting_deposit') &&
            result.depositPaid < result.depositDue && (
              <div className="space-y-3 rounded-[14px] border border-blush bg-surface-blush/70 p-3.5">
                <p className="text-sm font-semibold leading-relaxed text-maroon">
                  بانتظار تحويل العربون (<Price amount={result.depositDue - result.depositPaid} className="text-maroon" />) عبر إنستاباي وإرسال صورة التحويل على واتساب لبدء التنفيذ.
                </p>
                <InstapayPayButton amount={result.depositDue - result.depositPaid} />
                <WhatsAppContactButton
                  className="w-full"
                  label="إرسال صورة التحويل وتأكيد العربون على واتساب"
                  message={`مرحبا Petal، تم تحويل عربون الطلب رقم ${result.orderCode} بقيمة ${result.depositDue - result.depositPaid} ج.م.`}
                />
              </div>
            )}

          {result.timeline.length > 0 && (
            <div className="border-t border-border pt-3">
              <h2 className="mb-2 text-sm font-bold text-ink">سجل حالة الطلب</h2>
              <ol className="space-y-1.5 text-sm text-muted">
                {result.timeline.map((step, idx) => (
                  <li key={`${step.status}-${idx}`} className="flex items-center justify-between gap-2">
                    <span className="font-medium text-ink">{step.label}</span>
                    <span className="text-xs">
                      {new Date(step.at).toLocaleDateString('ar-EG')}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          <p className="text-xs text-muted">
            حفاظا على الخصوصية لا يظهر العنوان الكامل في صفحة تتبع الطلب.
          </p>
        </section>
      )}
    </div>
  );
}
