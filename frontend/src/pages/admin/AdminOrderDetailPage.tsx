import { ArrowRight, CheckCircle2, MessageCircle, Play, Truck, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, apiFetch, type AdminOrder } from '../../api/client';
import { Price } from '../../components/Price';
import { StatusPill } from '../../components/StatusPill';
import { orderStatusTone } from '../../utils/orderStatus';
import { orderWhatsappUrl } from '../../utils/orderWhatsapp';

export function AdminOrderDetailPage() {
  const { orderId } = useParams();
  const [order, setOrder] = useState<AdminOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!orderId) return;
    let active = true;
    apiFetch<{ order: AdminOrder }>(`/api/admin/orders/${orderId}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setOrder(res.order);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'تعذر تحميل تفاصيل الطلب.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderId]);

  const handleTransition = async (status: string, successText: string) => {
    if (!order) return;
    setBusy(true);
    setError(null);
    setActionMsg(null);
    try {
      const res = await apiFetch<{ order: AdminOrder }>(
        `/api/admin/orders/${order._id}/status`,
        {
          method: 'POST',
          body: JSON.stringify({ status }),
        },
      );
      setOrder(res.order);
      setActionMsg(successText);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر تحديث حالة الطلب.');
    } finally {
      setBusy(false);
    }
  };

  const handleRecordDeposit = async () => {
    if (!order) return;
    const due = Math.max(0, order.depositDue - order.depositPaid);
    if (due <= 0) return;
    setBusy(true);
    setError(null);
    setActionMsg(null);
    try {
      const res = await apiFetch<{ order: AdminOrder }>(
        `/api/admin/orders/${order._id}/payments`,
        {
          method: 'POST',
          body: JSON.stringify({
            amount: due,
            type: 'deposit',
            method: 'instapay',
            referenceNote: 'تأكيد يدوي من لوحة الإدارة',
          }),
        },
      );
      setOrder(res.order);
      setActionMsg('تم تسجيل استلام العربون وتحديث حالة الطلب.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر تسجيل العربون.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-muted">جار تحميل الطلب...</div>;
  }

  if (!order) {
    return (
      <div className="space-y-4">
        <p className="rounded-[14px] border border-danger/25 bg-danger-bg p-4 text-sm text-danger">
          {error ?? 'الطلب غير موجود.'}
        </p>
        <Link to="/admin/orders" className="text-sm font-bold text-maroon underline">
          العودة لقائمة الطلبات
        </Link>
      </div>
    );
  }

  const depositRemaining = Math.max(0, order.depositDue - order.depositPaid);
  const canCancel = [
    'pending_confirmation',
    'awaiting_deposit',
    'deposit_confirmed',
    'in_production',
    'ready',
  ].includes(order.status);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/admin/orders"
            aria-label="العودة إلى قائمة الطلبات"
            className="touch-target inline-flex h-11 w-11 items-center justify-center rounded-[14px] border border-border-strong bg-surface text-ink hover:border-maroon"
          >
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </Link>
          <div>
            <p className="text-xs text-muted">تفاصيل الطلب</p>
            <h1 dir="ltr" className="text-start text-2xl font-extrabold text-maroon">
              {order.orderCode}
            </h1>
          </div>
        </div>
        <StatusPill
          label={order.statusLabel}
          tone={orderStatusTone(order.status)}
        />
      </div>

      {actionMsg && (
        <div role="status" className="rounded-[14px] border border-success/25 bg-success-bg p-3 text-sm font-semibold text-success">
          {actionMsg}
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-[14px] border border-danger/25 bg-danger-bg p-3 text-sm font-semibold text-danger">
          {error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <section className="space-y-2 rounded-[18px] border border-border bg-surface p-5 shadow-[var(--shadow-card)]">
            <h2 className="text-base font-bold text-ink">بيانات الطلب والتوصيل</h2>
            <p className="text-sm text-ink">الاسم: {order.customerName}</p>
            <p className="text-sm text-ink">
              الهاتف: <span dir="ltr">{order.mobile}</span>
            </p>
            <p className="text-sm text-ink">المنطقة: {order.zoneSnapshot.name}</p>
            <p className="text-sm text-ink">العنوان: {order.address}</p>
            {order.notes && (
              <p className="rounded-[12px] bg-cream p-2.5 text-sm text-ink">
                ملاحظات العميل: {order.notes}
              </p>
            )}
          </section>

          <section className="space-y-2 rounded-[18px] border border-border bg-surface p-5 shadow-[var(--shadow-card)]">
            <h2 className="text-base font-bold text-ink">المنتجات والتغليف</h2>
            <ul className="space-y-2 text-sm text-ink">
              {order.items.map((item, idx) => (
                <li key={`${item.productName}-${idx}`} className="border-b border-border pb-2 last:border-0">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold">
                      {item.productName} × {item.quantity.toLocaleString('ar-EG')}
                    </span>
                    <Price amount={item.unitPrice * item.quantity} className="text-maroon" />
                  </div>
                </li>
              ))}
            </ul>
            {order.giftMessage && (
              <blockquote className="rounded-[14px] border border-blush bg-surface-blush p-3 text-sm text-ink">
                رسالة الإهداء: «{order.giftMessage}»
              </blockquote>
            )}
          </section>
        </div>

        <div className="space-y-4 lg:col-span-5">
          <section className="space-y-3 rounded-[18px] border border-border bg-surface p-5 shadow-[var(--shadow-card)]">
            <h2 className="text-base font-bold text-ink">المبالغ وحالة العربون</h2>
            <div className="flex justify-between text-sm">
              <span className="text-muted">الإجمالي</span>
              <Price amount={order.total} className="text-ink" />
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted">العربون المطلوب عبر إنستاباي</span>
              <Price amount={order.depositDue} className="text-maroon" />
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted">العربون المدفوع</span>
              <Price amount={order.depositPaid} className="text-success" />
            </div>
            <div className="flex justify-between border-t border-border pt-2 text-sm">
              <span className="text-muted">المتبقي عند الاستلام</span>
              <Price amount={order.remainder} className="text-ink" />
            </div>
          </section>

          <section className="space-y-3 rounded-[18px] border border-border bg-surface p-5 shadow-[var(--shadow-card)]">
            <h2 className="text-base font-bold text-ink">الخطوة التالية</h2>

            {order.status === 'pending_confirmation' && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void handleTransition('awaiting_deposit', 'تم تأكيد الطلب وبانتظار العربون.')
                  }
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-maroon px-4 text-sm font-bold text-white hover:bg-maroon-dark disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>تأكيد الطلب (بانتظار العربون)</span>
                </button>
                {depositRemaining > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRecordDeposit()}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] border border-maroon bg-surface-blush px-4 text-sm font-bold text-maroon hover:bg-blush/50 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>تسجيل استلام العربون مباشرة</span>
                  </button>
                )}
                <p className="text-xs text-muted">
                  لبدء التنفيذ: يرجى تأكيد الطلب وتسجيل استلام العربون أولا.
                </p>
              </>
            )}

            {order.status === 'awaiting_deposit' && (
              <>
                {depositRemaining > 0 ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRecordDeposit()}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-maroon px-4 text-sm font-bold text-white hover:bg-maroon-dark disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>تسجيل استلام العربون</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void handleTransition('deposit_confirmed', 'تم تأكيد العربون.')
                    }
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-maroon px-4 text-sm font-bold text-white hover:bg-maroon-dark disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>تأكيد العربون</span>
                  </button>
                )}
                <p className="text-xs text-muted">يرجى تسجيل استلام العربون أولا قبل بدء التنفيذ.</p>
              </>
            )}

            {order.status === 'deposit_confirmed' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleTransition('in_production', 'بدأ تنفيذ الطلب.')}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-maroon px-4 text-sm font-bold text-white hover:bg-maroon-dark disabled:opacity-50"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>بدء التنفيذ</span>
              </button>
            )}

            {order.status === 'in_production' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleTransition('ready', 'تم تحديد الطلب كجاهز للتوصيل.')}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-maroon px-4 text-sm font-bold text-white hover:bg-maroon-dark disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>تحديد كجاهز للتوصيل</span>
              </button>
            )}

            {order.status === 'ready' && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void handleTransition('out_for_delivery', 'تم تحويل الطلب إلى خرج للتوصيل.')
                }
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-maroon px-4 text-sm font-bold text-white hover:bg-maroon-dark disabled:opacity-50"
              >
                <Truck className="h-4 w-4" aria-hidden="true" />
                <span>خرج للتوصيل</span>
              </button>
            )}

            {order.status === 'out_for_delivery' && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleTransition('delivered', 'تم تسجيل تسليم الطلب.')}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-success px-4 text-sm font-bold text-white disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>تم التسليم</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void handleTransition('ready', 'تم إرجاع الطلب إلى جاهز للتوصيل.')
                  }
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] border border-border-strong bg-surface px-4 text-sm font-bold text-ink disabled:opacity-50"
                >
                  <span>تعذر التسليم (إرجاع لجاهز)</span>
                </button>
              </>
            )}

            {order.status === 'delivered' && (
              <p className="rounded-[12px] bg-success-bg p-3 text-sm font-semibold text-success">
                تم تسليم هذا الطلب للعميل بنجاح.
              </p>
            )}

            {order.status === 'cancelled' && (
              <div className="space-y-1 rounded-[12px] bg-danger-bg p-3 text-sm text-danger">
                <p className="font-bold">تم إلغاء هذا الطلب.</p>
                {order.cancellationRefundNote && <p>{order.cancellationRefundNote}</p>}
              </div>
            )}

            <a
              href={orderWhatsappUrl(order)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] border border-success/40 bg-success-bg px-4 text-sm font-bold text-success hover:border-success"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>إرسال تحديث الحالة على واتساب</span>
            </a>

            {canCancel && (
              <div className="border-t border-border pt-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleTransition('cancelled', 'تم إلغاء الطلب.')}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] border border-danger/40 bg-danger-bg px-4 text-sm font-bold text-danger hover:bg-danger/15 disabled:opacity-50"
                >
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  <span>إلغاء الطلب</span>
                </button>
                <p className="mt-1.5 text-xs text-muted">
                  {order.productionStartedAt
                    ? 'تنبيه: بدأ التنفيذ بالفعل، لذا العربون غير قابل للاسترداد.'
                    : 'الإلغاء قبل بدء التنفيذ يتيح استرداد العربون كاملا.'}
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
