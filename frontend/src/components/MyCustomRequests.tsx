import { Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiFetch, type ApiMyCustomRequest } from '../api/client';
import { Price } from './Price';
import { StatusPill } from './StatusPill';

const STATUS_LABELS: Record<ApiMyCustomRequest['status'], string> = {
  new: 'قيد المراجعة',
  quoted: 'وصل السعر المقترح',
  accepted: 'تمت الموافقة على السعر',
  rejected: 'تم الرفض',
};

export function MyCustomRequests() {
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

  if (!loading && !error && requests.length === 0) return null;

  return (
    <section aria-label="طلبات التصميم الخاص" className="space-y-3">
      <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink">
        <Sparkles className="h-5 w-5 text-maroon" aria-hidden="true" />
        طلبات التصميم الخاص
      </h2>

      {loading && (
        <div className="rounded-[18px] border border-border bg-surface p-6 text-center text-sm text-muted">
          جار تحميل طلبات التصميم الخاص...
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-[14px] border border-danger/25 bg-danger-bg p-4 text-sm text-danger"
        >
          {error}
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
            <p className="text-xs text-muted">
              {new Date(request.createdAt).toLocaleDateString('ar-EG')}
            </p>
            <StatusPill
              label={STATUS_LABELS[request.status]}
              tone={
                request.status === 'accepted'
                  ? 'success'
                  : request.status === 'rejected'
                    ? 'danger'
                    : request.status === 'quoted'
                      ? 'warning'
                      : 'info'
              }
            />
          </div>

          <p className="text-sm leading-relaxed text-ink">{request.description}</p>

          {request.status === 'new' && (
            <p className="rounded-[14px] bg-cream p-3 text-sm text-muted">
              الطلب قيد المراجعة. عند تحديد السعر والمدة سيظهر هنا ويصل إشعار في أعلى الصفحة.
            </p>
          )}

          {request.quotedPrice !== null && request.status !== 'new' && (
            <div className="space-y-1.5 rounded-[14px] border border-blush bg-surface-blush/60 p-3.5 text-sm">
              <p>
                <span className="text-muted">السعر المقترح: </span>
                <Price amount={request.quotedPrice} className="text-maroon" />
              </p>
              {request.quotedDeposit !== null && (
                <p>
                  <span className="text-muted">العربون المطلوب: </span>
                  <Price amount={request.quotedDeposit} className="text-ink" />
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
          )}

          {request.status === 'accepted' && (
            <p className="rounded-[14px] bg-success-bg p-3 text-sm font-semibold text-success">
              تمت الموافقة على السعر. سيتم التواصل عبر واتساب لتأكيد العربون وبدء التنفيذ.
            </p>
          )}
        </article>
      ))}
    </section>
  );
}
