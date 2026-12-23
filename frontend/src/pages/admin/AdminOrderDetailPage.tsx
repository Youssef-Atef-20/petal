import { ArrowRight, CheckCircle2, Play, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, apiFetch, type AdminOrder } from '../../api/client';
import { Price } from '../../components/Price';
import { StatusPill } from '../../components/StatusPill';

export function AdminOrderDetailPage() {
  const { orderId } = useParams();
  const [order, setOrder] = useState<AdminOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadOrder = async () => {
    if (!orderId) return;
    try {
      const res = await apiFetch<{ order: AdminOrder }>(`/api/admin/orders/${orderId}`);
      setError(null);
      setOrder(res.order);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذّر تحميل تفاصيل الطلب.');
    } finally {
      setLoading(false);
    }
  };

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
        setError(err instanceof ApiError ? err.message : 'تعذّر تحميل تفاصيل الطلب.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderId]);

  const handleTransition = async (status: string) => {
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
      setActionMsg('تم تحديث حالة الطلب بنجاح.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذّر تحديث حالة الطلب.');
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
      await apiFetch(`/api/admin/orders/${order._id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amount: due,
          type: 'deposit',
          method: 'instapay',
          referenceNote: 'تأكيد يدوي من لوحة الإدارة',
        }),
      });
      await loadOrder();
      setActionMsg('تم تسجيل استلام العربون.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذّر تسجيل العربون.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-muted">جارٍ تحميل الطلب...</div>;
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
        <StatusPill label={order.statusLabel} tone="info" />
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
            <h2 className="text-base font-bold text-ink">بيانات العميلة والتوصيل</h2>
            <p className="text-sm text-ink">الاسم: {order.customerName}</p>
            <p className="text-sm text-ink">
              الهاتف: <span dir="ltr">{order.mobile}</span>
            </p>
            <p className="text-sm text-ink">المنطقة: {order.zoneSnapshot.name}</p>
            <p className="text-sm text-ink">العنوان: {order.address}</p>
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

          <section className="space-y-2.5 rounded-[18px] border border-border bg-surface p-5 shadow-[var(--shadow-card)]">
            <h2 className="text-base font-bold text-ink">إجراءات الطلب</h2>
            <button
              type="button"
              disabled={busy || order.depositPaid >= order.depositDue}
              onClick={handleRecordDeposit}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-maroon px-4 text-sm font-bold text-white disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>تسجيل استلام العربون</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleTransition('in_production')}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] border border-border-strong bg-surface px-4 text-sm font-bold text-ink hover:border-maroon disabled:opacity-50"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>بدء التنفيذ</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleTransition('cancelled')}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] border border-danger/40 bg-danger-bg px-4 text-sm font-bold text-danger disabled:opacity-50"
            >
              <XCircle className="h-4 w-4" aria-hidden="true" />
              <span>إلغاء الطلب</span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
