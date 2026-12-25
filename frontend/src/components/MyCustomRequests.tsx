import { Image as ImageIcon, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, apiFetch, type ApiMyCustomRequest } from '../api/client';
import { useAppSelector } from '../store/hooks';
import { orderStatusTone } from '../utils/orderStatus';
import { CopyOrderCode } from './CopyOrderCode';
import { InstapayPayButton } from './InstapayPayButton';
import { Price } from './Price';
import { StatusPill } from './StatusPill';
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

const FINAL_STATUSES = new Set<ApiMyCustomRequest['status']>(['delivered', 'rejected', 'cancelled']);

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

  return (
    <section aria-label="طلبات التصميم الخاص" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink">
          <Sparkles className="h-5 w-5 text-maroon" aria-hidden="true" />
          طلبات التصميم الخاص
        </h2>
        <WhatsAppContactButton message="مرحبا Petal، عندي استفسار بخصوص طلب تصميم خاص." />
      </div>

      {loading && (
        <div className="rounded-[18px] border border-border bg-surface p-8 text-center text-sm text-muted">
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

      {!loading && !error && requests.length === 0 && (
        <div className="rounded-[18px] border border-border bg-surface p-8 text-center">
          <p className="text-sm text-muted">
            لا توجد طلبات تصميم خاص على هذا الحساب حتى الآن.
          </p>
          <Link
            to="/custom-design"
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-[14px] bg-maroon px-5 text-sm font-bold text-white hover:bg-maroon-dark"
          >
            طلب تصميم خاص
          </Link>
        </div>
      )}

      {requests.map((request) => {
        const depositDue =
          request.quotedDeposit ??
          (request.quotedPrice !== null ? Math.ceil(request.quotedPrice * 0.5) : 0);
        const depositRemaining = Math.max(0, depositDue - request.depositPaid);
        const remainder =
          request.quotedPrice !== null
            ? Math.max(0, request.quotedPrice - request.depositPaid)
            : 0;
        const thumbUrl = request.referenceImageUrls?.[0];
        const isFinal = FINAL_STATUSES.has(request.status);

        return (
          <article
            key={request.id}
            className="space-y-3 rounded-[18px] border border-border bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5"
          >
            {/* 1. Card header: request code + date on start, status pill on end */}
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                {request.requestCode ? (
                  <CopyOrderCode orderCode={request.requestCode} variant="compact" />
                ) : (
                  <p className="text-sm font-bold text-ink">طلب تصميم خاص</p>
                )}
                <p className="text-xs text-muted">
                  {new Date(request.createdAt).toLocaleDateString('ar-EG')}
                  {request.quotedLeadTime ? ` • مدة التنفيذ: ${request.quotedLeadTime}` : ''}
                </p>
              </div>
              <StatusPill
                label={STATUS_LABELS[request.status]}
                tone={orderStatusTone(request.status)}
              />
            </div>

            {/* 2. Deposit banner (matches store orders) */}
            {request.status === 'accepted' && depositRemaining > 0 && (
              <div className="space-y-3 rounded-[14px] border border-blush bg-surface-blush/70 p-3">
                <p className="text-sm font-semibold leading-relaxed text-maroon">
                  بانتظار العربون علشان نبدأ نشتغل على طلبك. ابعت{' '}
                  <Price amount={depositRemaining} className="text-maroon" /> على إنستاباي وابعت
                  صورة التحويل على واتساب، وأول ما يوصل هنبدأ التنفيذ على طول.
                </p>
                <InstapayPayButton amount={depositRemaining} />
              </div>
            )}

            {/* 3. Calm info box before quote, or quote decision box when quoted */}
            {request.status === 'new' && (
              <p className="rounded-[14px] border border-border bg-cream p-3 text-sm leading-relaxed text-muted">
                الطلب قيد المراجعة الآن. عند تحديد السعر ومدة التنفيذ سيظهر هنا وسيصل إشعار في
                أعلى الصفحة.
              </p>
            )}

            {request.status === 'quoted' && request.quotedPrice !== null && (
              <div className="space-y-3 rounded-[14px] border border-blush bg-surface-blush/70 p-3.5 text-sm">
                <div className="space-y-1">
                  <p className="font-bold text-maroon">تفاصيل السعر المقترح</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs sm:text-sm">
                    <span>
                      <span className="text-muted">السعر: </span>
                      <Price amount={request.quotedPrice} className="text-ink" />
                    </span>
                    <span>
                      <span className="text-muted">العربون: </span>
                      <Price amount={depositDue} className="text-maroon" />
                    </span>
                    <span>
                      <span className="text-muted">المتبقي: </span>
                      <Price
                        amount={Math.max(0, request.quotedPrice - depositDue)}
                        className="text-ink"
                      />
                    </span>
                  </div>
                  {request.quoteNote && (
                    <p className="pt-1 leading-relaxed text-muted">{request.quoteNote}</p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={decidingId === request.id}
                    onClick={() => void decide(request.id, 'accepted')}
                    className="inline-flex min-h-11 flex-1 items-center justify-center rounded-[14px] bg-maroon px-4 text-sm font-bold text-white hover:bg-maroon-dark disabled:opacity-60"
                  >
                    {decidingId === request.id ? 'جار التسجيل...' : 'الموافقة على السعر'}
                  </button>
                  <button
                    type="button"
                    disabled={decidingId === request.id}
                    onClick={() => void decide(request.id, 'rejected')}
                    className="inline-flex min-h-11 flex-1 items-center justify-center rounded-[14px] border border-border-strong bg-surface px-4 text-sm font-bold text-danger hover:border-danger hover:bg-danger-bg disabled:opacity-60"
                  >
                    رفض السعر
                  </button>
                </div>
              </div>
            )}

            {/* 4. Request summary line: thumbnail + truncated description */}
            <div className="flex items-center gap-3 text-sm text-ink">
              {thumbUrl ? (
                <img
                  src={thumbUrl}
                  alt="الصورة المرجعية للتصميم"
                  width={56}
                  height={56}
                  loading="lazy"
                  decoding="async"
                  className="h-14 w-14 shrink-0 rounded-[12px] border border-border bg-surface-warm object-cover"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[12px] border border-border bg-surface-warm text-muted"
                >
                  <ImageIcon className="h-5 w-5" />
                </div>
              )}
              <p className="line-clamp-2 min-w-0 flex-1 leading-relaxed text-ink">
                {request.description}
              </p>
            </div>

            {/* 5. Card footer: money summary on one side, WhatsApp action on the other */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-sm">
              <div className="space-y-0.5">
                {request.quotedPrice !== null ? (
                  <>
                    <p>
                      <span className="text-muted">الإجمالي: </span>
                      <Price amount={request.quotedPrice} className="text-ink" />
                    </p>
                    <p className="text-xs text-muted">
                      العربون المدفوع:{' '}
                      <Price amount={request.depositPaid} className="text-success" /> • المتبقي:{' '}
                      <Price amount={remainder} className="text-maroon" />
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-muted">السعر يتحدد بعد مراجعة التصميم</p>
                )}
              </div>

              {!isFinal && (
                <div className="flex flex-wrap gap-2">
                  <WhatsAppContactButton
                    label={
                      request.status === 'accepted' || request.status === 'quoted'
                        ? 'تواصل تأكيد العربون عن طريق الواتساب'
                        : 'التواصل عبر واتساب'
                    }
                    message={[
                      request.status === 'accepted'
                        ? 'مرحبا Petal، عايز اعمل تأكيد العربون لطلب التصميم الخاص.'
                        : 'مرحبا Petal، عندي استفسار بخصوص طلب التصميم الخاص.',
                      request.requestCode ? `رقم الطلب: ${request.requestCode}` : '',
                      customer ? `الاسم: ${customer.name}` : '',
                      customer ? `رقم الموبايل: ${customer.mobile}` : '',
                      `وصف الطلب: ${request.description}`,
                      request.quotedPrice !== null ? `الإجمالي: ${request.quotedPrice} ج.م.` : '',
                      depositDue > 0 ? `العربون المطلوب: ${depositDue} ج.م.` : '',
                      request.depositPaid > 0 ? `العربون المدفوع: ${request.depositPaid} ج.م.` : '',
                      request.quotedPrice !== null ? `المتبقي عند الاستلام: ${remainder} ج.م.` : '',
                      request.quotedLeadTime ? `مدة التنفيذ: ${request.quotedLeadTime}` : '',
                      `حالة الطلب: ${STATUS_LABELS[request.status]}`,
                    ]
                      .filter(Boolean)
                      .join('\n')}
                  />
                </div>
              )}
            </div>
          </article>
        );
      })}
    </section>
  );
}
