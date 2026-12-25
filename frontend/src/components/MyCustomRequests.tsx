import { Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiFetch, type ApiMyCustomRequest } from '../api/client';
import { CopyOrderCode } from './CopyOrderCode';
import { Price } from './Price';
import { StatusPill } from './StatusPill';
import { useAppSelector } from '../store/hooks';
import { InstapayPayButton } from './InstapayPayButton';
import { WhatsAppContactButton } from './WhatsAppContactButton';

const STATUS_LABELS: Record<ApiMyCustomRequest['status'], string> = {
  new: 'قيد المراجعة',
  quoted: 'وصل السعر المقترح',
  accepted: 'بانتظار العربون',
  rejected: 'تم الرفض',
  deposit_confirmed: 'تم تأكيد العربون',
  in_production: 'قيد التنفيذ',
  ready: 'جاهز للتوصيل',
  out_for_delivery: 'خرج للتوصيل',
  delivered: 'تم التسليم',
  cancelled: 'ملغي',
};

const STATUS_MESSAGES: Partial<Record<ApiMyCustomRequest['status'], string>> = {
  deposit_confirmed: 'تم تأكيد استلام العربون. الخطوة التالية بدء التنفيذ.',
  in_production: 'طلبك قيد التنفيذ الآن، وهنبلغك أول ما يجهز.',
  ready: 'طلبك جاهز للتوصيل.',
  out_for_delivery: 'طلبك خرج للتوصيل، والمتبقي يدفع عند الاستلام.',
  delivered: 'تم تسليم طلبك بنجاح. شكرا لطلبك من Petal.',
  cancelled: 'تم إلغاء هذا الطلب. للاستفسار تواصل معانا على واتساب.',
};

export function MyCustomRequests() {
  const { customer } = useAppSelector((state) => state.auth);
  const [requests, setRequests] = useState<ApiMyCustomRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [decidingId, setDecidingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ requests: ApiMyCustomRequest[] }>(
        '/api/account/custom-requests',
      );
      setRequests(res.requests);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر تحميل طلبات التصميم الخاص.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const decide = async (id: string, decision: 'accepted' | 'rejected') => {
    setDecidingId(id);
    setError(null);
    setMessage(null);
    try {
      const res = await apiFetch<{ request: { status: string; message: string } }>(
        `/api/account/custom-requests/${id}/decision`,
        {
          method: 'POST',
          body: JSON.stringify({ decision }),
        },
      );
      setMessage(res.request.message);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر تسجيل القرار الآن.');
      await load();
    } finally {
      setDecidingId(null);
    }
  };

  if (!loading && !error && requests.length === 0) {
    return (
      <section aria-label="طلبات التصميم الخاص" className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink">
          <Sparkles className="h-5 w-5 text-maroon" aria-hidden="true" />
          طلبات التصميم الخاص
        </h2>
        <div className="rounded-[18px] border border-border bg-surface p-8 text-center">
          <p className="text-sm text-muted">
            لا توجد طلبات تصميم خاص على هذا الحساب حتى الآن. طلبات المنتجات الجاهزة من المتجر
            موجودة في تبويب طلبات المتجر.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link
              to="/custom-design"
              className="inline-flex min-h-11 items-center justify-center rounded-[14px] bg-maroon px-5 text-sm font-bold text-white hover:bg-maroon-dark"
            >
              اطلب تصميم خاص
            </Link>
            <WhatsAppContactButton message="مرحبا Petal، عندي استفسار بخصوص طلب تصميم خاص." />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section aria-label="طلبات التصميم الخاص" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink">
          <Sparkles className="h-5 w-5 text-maroon" aria-hidden="true" />
          طلبات التصميم الخاص
        </h2>
        <WhatsAppContactButton message="مرحبا Petal، عندي استفسار بخصوص طلب تصميم خاص." />
      </div>

      {loading && (
        <div className="rounded-[18px] border border-border bg-surface p-6 text-center text-sm text-muted">
          جار تحميل طلبات التصميم الخاص...
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-danger/25 bg-danger-bg p-4 text-sm text-danger"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void load();
            }}
            className="min-h-11 rounded-[12px] border border-danger/40 bg-surface px-4 text-sm font-bold text-danger hover:bg-danger-bg"
          >
            إعادة المحاولة
          </button>
        </div>
      )}
      {message && (
        <div
          role="status"
          className="rounded-[14px] border border-success/25 bg-success-bg p-4 text-sm font-semibold text-success"
        >
          {message}
        </div>
      )}

      {requests.map((request) => (
        <article
          key={request.id}
          className="space-y-3 rounded-[18px] border border-border bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              {request.requestCode && (
                <CopyOrderCode orderCode={request.requestCode} variant="compact" />
              )}
              <p className="text-xs text-muted">
                {new Date(request.createdAt).toLocaleDateString('ar-EG')}
              </p>
            </div>
            <StatusPill
              label={STATUS_LABELS[request.status]}
              tone={
                request.status === 'deposit_confirmed' || request.status === 'delivered'
                  ? 'success'
                  : request.status === 'rejected' || request.status === 'cancelled'
                    ? 'danger'
                    : request.status === 'quoted' || request.status === 'accepted'
                      ? 'orange'
                      : request.status === 'in_production'
                        ? 'purple'
                        : request.status === 'ready'
                          ? 'teal'
                          : request.status === 'out_for_delivery'
                            ? 'info'
                            : 'amber'
              }
            />
          </div>

          <p className="text-sm leading-relaxed text-ink">{request.description}</p>

          {request.status === 'new' && (
            <div className="space-y-2 rounded-[14px] bg-cream p-3 text-sm text-muted">
              <p>
                الطلب قيد المراجعة الآن. سيصل إشعار في أعلى الصفحة وتظهر تفاصيل السعر ومدة
                التنفيذ هنا فور تسعير الإدارة للطلب.
              </p>
              <WhatsAppContactButton
                label="استفسار عبر واتساب"
                message={[
                  'مرحبا Petal، عندي استفسار بخصوص طلب التصميم الخاص:',
                  request.requestCode ? `رقم الطلب: ${request.requestCode}` : '',
                  customer ? `الاسم: ${customer.name}` : '',
                  customer ? `رقم الموبايل: ${customer.mobile}` : '',
                  `وصف الطلب: ${request.description}`,
                ]
                  .filter(Boolean)
                  .join('\n')}
              />
            </div>
          )}

          {request.quotedPrice !== null && request.status !== 'new' && (
            <div className="space-y-1.5 rounded-[14px] border border-blush bg-surface-blush/60 p-3.5 text-sm">
              <p>
                <span className="text-muted">السعر المقترح: </span>
                <Price amount={request.quotedPrice} className="text-maroon" />
              </p>
              {(request.quotedDeposit !== null || request.quotedPrice > 0) && (
                <p>
                  <span className="text-muted">العربون المطلوب: </span>
                  <Price
                    amount={request.quotedDeposit ?? Math.ceil(request.quotedPrice * 0.5)}
                    className="text-ink"
                  />
                </p>
              )}
              {request.depositPaid > 0 && (
                <p>
                  <span className="text-muted">العربون المدفوع: </span>
                  <Price amount={request.depositPaid} className="text-success" />
                </p>
              )}
              {request.quotedLeadTime && (
                <p>
                  <span className="text-muted">مدة التنفيذ: </span>
                  <span className="font-semibold text-ink">{request.quotedLeadTime}</span>
                </p>
              )}
              {request.quoteNote && (
                <p className="leading-relaxed text-muted">{request.quoteNote}</p>
              )}
            </div>
          )}

          {request.status === 'quoted' && (
            <div className="space-y-2.5">
              <p className="text-xs leading-relaxed text-muted">
                الخطوة التالية: الموافقة على السعر لإظهار بيانات دفع العربون عبر إنستاباي، أو رفض
                السعر في حال عدم التناسب.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={decidingId === request.id}
                  onClick={() => void decide(request.id, 'accepted')}
                  className="inline-flex min-h-12 flex-1 items-center justify-center rounded-[16px] bg-maroon px-5 text-base font-bold text-white hover:bg-maroon-dark disabled:opacity-60"
                >
                  {decidingId === request.id ? 'جار التسجيل...' : 'الموافقة على السعر'}
                </button>
                <button
                  type="button"
                  disabled={decidingId === request.id}
                  onClick={() => void decide(request.id, 'rejected')}
                  className="inline-flex min-h-12 flex-1 items-center justify-center rounded-[16px] border border-danger/40 bg-surface px-5 text-base font-bold text-danger hover:bg-danger-bg disabled:opacity-60"
                >
                  رفض السعر
                </button>
              </div>
              <WhatsAppContactButton
                label="استفسار عن السعر عبر واتساب"
                message={[
                  'مرحبا Petal، عندي استفسار بخصوص السعر المقترح لطلب التصميم الخاص:',
                  request.requestCode ? `رقم الطلب: ${request.requestCode}` : '',
                  customer ? `الاسم: ${customer.name}` : '',
                  customer ? `رقم الموبايل: ${customer.mobile}` : '',
                  `وصف الطلب: ${request.description}`,
                  request.quotedPrice !== null ? `السعر المقترح: ${request.quotedPrice} ج.م.` : '',
                ]
                  .filter(Boolean)
                  .join('\n')}
              />
            </div>
          )}

          {request.status === 'accepted' && (() => {
            const depositDue =
              request.quotedDeposit ??
              (request.quotedPrice !== null ? Math.ceil(request.quotedPrice * 0.5) : null);
            return (
              <div className="space-y-3 rounded-[14px] border border-blush bg-surface-blush/70 p-3.5">
                <p className="text-sm font-semibold leading-relaxed text-maroon">
                  بانتظار تحويل العربون لبدء تنفيذ الطلب. يرجى دفع العربون عبر إنستاباي ثم إرسال
                  صورة التحويل على واتساب، وسيبدأ التنفيذ فور تأكيد الإدارة.
                </p>
                {depositDue !== null && depositDue > 0 && (
                  <InstapayPayButton amount={depositDue} />
                )}
                <WhatsAppContactButton
                  className="w-full"
                  label="إرسال صورة التحويل وتأكيد العربون على واتساب"
                  message={[
                    'مرحبا Petal، تم تحويل عربون طلب التصميم الخاص:',
                    request.requestCode ? `رقم الطلب: ${request.requestCode}` : '',
                    customer ? `الاسم: ${customer.name}` : '',
                    customer ? `رقم الموبايل: ${customer.mobile}` : '',
                    `وصف الطلب: ${request.description}`,
                    request.quotedPrice !== null ? `السعر المقترح: ${request.quotedPrice} ج.م.` : '',
                    depositDue !== null ? `العربون المطلوب: ${depositDue} ج.م.` : '',
                    request.quotedLeadTime ? `مدة التنفيذ: ${request.quotedLeadTime}` : '',
                  ]
                    .filter(Boolean)
                    .join('\n')}
                />
              </div>
            );
          })()}

          {STATUS_MESSAGES[request.status] && (
            <p className="rounded-[14px] bg-cream p-3 text-sm font-semibold text-ink">
              {STATUS_MESSAGES[request.status]}
            </p>
          )}
        </article>
      ))}
    </section>
  );
}
