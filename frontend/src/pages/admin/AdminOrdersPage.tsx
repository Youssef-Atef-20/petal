import { Eye } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, apiFetch, type AdminOrder } from '../../api/client';
import { FilterChips, type FilterChipOption } from '../../components/FilterChips';
import { Price } from '../../components/Price';
import { StatusPill } from '../../components/StatusPill';

type OrderFilter =
  | 'all'
  | 'pending_confirmation'
  | 'awaiting_deposit'
  | 'deposit_confirmed'
  | 'in_production'
  | 'ready'
  | 'delivered';

const FILTERS: FilterChipOption<OrderFilter>[] = [
  { value: 'all', label: 'الكل' },
  { value: 'pending_confirmation', label: 'بانتظار التأكيد' },
  { value: 'awaiting_deposit', label: 'بانتظار العربون' },
  { value: 'in_production', label: 'قيد التنفيذ' },
  { value: 'ready', label: 'جاهز' },
  { value: 'delivered', label: 'تم التسليم' },
];

export function AdminOrdersPage() {
  const [filter, setFilter] = useState<OrderFilter>('all');
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = filter === 'all' ? '' : `?status=${encodeURIComponent(filter)}`;
    apiFetch<{ orders: AdminOrder[] }>(`/api/admin/orders${qs}`)
      .then((res) => {
        if (!active) return;
        setError(null);
        setOrders(res.orders);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'تعذّر تحميل الطلبات.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filter]);

  const handleFilterSelect = (next: OrderFilter) => {
    setLoading(true);
    setFilter(next);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">الطلبات</h1>
        <p className="mt-1 text-sm text-muted">
          تابعي الطلبات الجديدة وأكدي العربون عبر إنستاباي قبل بدء التنفيذ.
        </p>
      </div>

      <FilterChips
        options={FILTERS}
        selected={filter}
        onSelect={handleFilterSelect}
        ariaLabel="تصفية الطلبات حسب الحالة"
      />

      {loading && (
        <div className="rounded-[18px] border border-border bg-surface p-8 text-center text-sm text-muted">
          جارٍ تحميل الطلبات...
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-[16px] border border-danger/25 bg-danger-bg p-4 text-sm text-danger">
          {error}
        </div>
      )}

      {!loading && !error && orders.length === 0 && (
        <div className="rounded-[18px] border border-border bg-surface p-8 text-center text-sm text-muted">
          لا توجد طلبات في هذه الحالة حاليًا.
        </div>
      )}

      {!loading && !error && orders.length > 0 && (
        <>
          <div className="space-y-3 md:hidden">
            {orders.map((order) => (
              <article
                key={order._id}
                className="space-y-3 rounded-[18px] border border-border bg-surface p-4 shadow-[var(--shadow-card)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p dir="ltr" className="text-base font-extrabold text-maroon text-start">
                      {order.orderCode}
                    </p>
                    <p className="text-sm font-semibold text-ink">{order.customerName}</p>
                  </div>
                  <StatusPill
                    label={order.statusLabel}
                    tone={
                      order.status === 'cancelled'
                        ? 'danger'
                        : order.status === 'delivered' || order.status === 'ready'
                          ? 'success'
                          : order.status === 'awaiting_deposit'
                            ? 'warning'
                            : 'info'
                    }
                  />
                </div>
                <div className="flex items-center justify-between border-t border-border pt-3">
                  <div className="text-sm">
                    <span className="text-muted">الإجمالي: </span>
                    <Price amount={order.total} className="text-ink" />
                  </div>
                  <Link
                    to={`/admin/orders/${order._id}`}
                    className="touch-target inline-flex min-h-11 items-center gap-1.5 rounded-[14px] bg-maroon px-4 text-sm font-bold text-white"
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    <span>التفاصيل</span>
                  </Link>
                </div>
              </article>
            ))}
          </div>

          <div className="hidden overflow-x-auto rounded-[18px] border border-border bg-surface shadow-[var(--shadow-card)] md:block">
            <table className="w-full min-w-[680px] text-start text-sm">
              <thead className="border-b border-border bg-surface-warm/70 text-ink">
                <tr>
                  <th className="px-4 py-3 text-start font-bold">رقم الطلب</th>
                  <th className="px-4 py-3 text-start font-bold">العميلة</th>
                  <th className="px-4 py-3 text-start font-bold">المنطقة</th>
                  <th className="px-4 py-3 text-start font-bold">الحالة</th>
                  <th className="px-4 py-3 text-start font-bold">الإجمالي</th>
                  <th className="px-4 py-3 text-start font-bold">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {orders.map((order) => (
                  <tr key={order._id} className="hover:bg-cream/60">
                    <td dir="ltr" className="px-4 py-3 text-start font-bold text-maroon">
                      {order.orderCode}
                    </td>
                    <td className="px-4 py-3 font-medium text-ink">{order.customerName}</td>
                    <td className="px-4 py-3 text-muted">{order.zoneSnapshot.name}</td>
                    <td className="px-4 py-3">
                      <StatusPill label={order.statusLabel} tone="info" />
                    </td>
                    <td className="px-4 py-3">
                      <Price amount={order.total} className="text-ink" />
                    </td>
                    <td className="px-4 py-2">
                      <Link
                        to={`/admin/orders/${order._id}`}
                        className="touch-target inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border border-border-strong bg-surface px-4 text-sm font-semibold text-maroon hover:border-maroon hover:bg-surface-blush"
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                        <span>فتح الطلب</span>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
