import { useEffect, useState } from 'react';
import { ApiError, apiFetch, type ApiCustomRequest } from '../../api/client';
import { Price } from '../../components/Price';
import { StatusPill } from '../../components/StatusPill';
import { fieldInputClass } from '../../utils/format';

const STATUS_LABELS: Record<ApiCustomRequest['status'], string> = {
  new: 'جديد',
  quoted: 'تم التسعير',
  accepted: 'الزبون وافق على السعر',
  rejected: 'مرفوض',
};

export function AdminCustomRequestsPage() {
  const [requests, setRequests] = useState<ApiCustomRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [quotedPrice, setQuotedPrice] = useState('');
  const [quotedDeposit, setQuotedDeposit] = useState('');
  const [quotedLeadTime, setQuotedLeadTime] = useState('');
  const [quoteNote, setQuoteNote] = useState('');
  const [saving, setSaving] = useState(false);

  const loadRequests = async () => {
    try {
      const res = await apiFetch<{ requests: ApiCustomRequest[] }>('/api/admin/custom-requests');
      setRequests(res.requests);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر تحميل طلبات التصميم الخاص.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    apiFetch<{ requests: ApiCustomRequest[] }>('/api/admin/custom-requests')
      .then((res) => {
        if (!active) return;
        setRequests(res.requests);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'تعذر تحميل طلبات التصميم الخاص.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const startQuote = (req: ApiCustomRequest) => {
    setEditingId(req._id);
    setQuotedPrice(req.quotedPrice !== undefined ? String(req.quotedPrice) : '');
    setQuotedDeposit(req.quotedDeposit !== undefined ? String(req.quotedDeposit) : '');
    setQuotedLeadTime(req.quotedLeadTime ?? '');
    setQuoteNote(req.quoteNote ?? '');
  };

  const saveQuote = async (id: string, status: 'quoted' | 'accepted' | 'rejected') => {
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/custom-requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          quotedPrice: quotedPrice ? Number(quotedPrice) : undefined,
          quotedDeposit: quotedDeposit ? Number(quotedDeposit) : undefined,
          quotedLeadTime: quotedLeadTime.trim() || undefined,
          quoteNote: quoteNote.trim() || undefined,
        }),
      });
      setEditingId(null);
      await loadRequests();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر إرسال السعر للزبون.');
    } finally {
      setSaving(false);
    }
  };

  const whatsappQuoteUrl = (req: ApiCustomRequest) => {
    const digits = req.mobile.replace(/\D/g, '');
    const number = digits.startsWith('20') ? digits : `20${digits.replace(/^0/, '')}`;
    const text =
      req.quotedPrice !== undefined
        ? `مرحبا ${req.customerName}، بخصوص طلب التصميم الخاص من Petal: السعر المقترح ${req.quotedPrice} ج.م.، العربون ${req.quotedDeposit ?? ''} ج.م.، ومدة التنفيذ ${req.quotedLeadTime ?? ''}. ${req.quoteNote ?? ''}`
        : `مرحبا ${req.customerName}، بخصوص طلب التصميم الخاص من Petal.`;
    return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">طلبات التصميم الخاص</h1>
        <p className="mt-1 text-sm text-muted">
          مراجعة أفكار التصميم الخاص وتحديد السعر والعربون ومدة التنفيذ قبل التأكيد.
        </p>
      </div>

      {loading && <p className="text-sm text-muted">جار التحميل...</p>}
      {error && (
        <div role="alert" className="rounded-[14px] border border-danger/25 bg-danger-bg p-4 text-sm text-danger">
          {error}
        </div>
      )}
      {!loading && !error && requests.length === 0 && (
        <p className="rounded-[18px] border border-border bg-surface p-6 text-sm text-muted">
          لا توجد طلبات تصميم خاص حاليا.
        </p>
      )}

      <div className="space-y-4">
        {requests.map((req) => (
          <article
            key={req._id}
            className="space-y-3 rounded-[18px] border border-border bg-surface p-5 shadow-[var(--shadow-card)]"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-ink">{req.customerName}</h2>
                <p dir="ltr" className="text-start text-sm text-muted">
                  {req.mobile}
                </p>
                <p className="mt-1 text-xs font-semibold text-muted">
                  {req.customerId
                    ? 'عنده حساب، السعر هيوصله في الإشعارات وحسابه'
                    : 'ضيف من غير حساب، ابعت السعر على واتساب'}
                </p>
              </div>
              <StatusPill
                label={STATUS_LABELS[req.status]}
                tone={
                  req.status === 'accepted'
                    ? 'success'
                    : req.status === 'rejected'
                      ? 'danger'
                      : req.status === 'quoted'
                        ? 'warning'
                        : 'info'
                }
              />
            </div>

            <p className="text-sm leading-relaxed text-ink">{req.description}</p>

            {req.referenceImageUrls.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {req.referenceImageUrls.map((url, idx) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="block h-20 w-20 overflow-hidden rounded-[12px] border border-border"
                  >
                    <img
                      src={url}
                      alt={`صورة مرجعية ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </a>
                ))}
              </div>
            )}

            {req.quotedPrice !== undefined && (
              <div className="flex flex-wrap gap-4 rounded-[14px] bg-cream p-3 text-sm">
                <span>
                  السعر المقترح: <Price amount={req.quotedPrice} className="text-maroon" />
                </span>
                {req.quotedDeposit !== undefined && (
                  <span>
                    العربون: <Price amount={req.quotedDeposit} className="text-ink" />
                  </span>
                )}
                {req.quotedLeadTime && <span>المدة: {req.quotedLeadTime}</span>}
                {req.quoteNote && <span className="w-full text-muted">{req.quoteNote}</span>}
              </div>
            )}

            {editingId === req._id ? (
              <div className="space-y-3 border-t border-border pt-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <input
                    type="number"
                    min={0}
                    value={quotedPrice}
                    onChange={(e) => setQuotedPrice(e.target.value)}
                    placeholder="السعر (ج.م.)"
                    className={fieldInputClass(false)}
                  />
                  <input
                    type="number"
                    min={0}
                    value={quotedDeposit}
                    onChange={(e) => setQuotedDeposit(e.target.value)}
                    placeholder="العربون (ج.م.)"
                    className={fieldInputClass(false)}
                  />
                  <input
                    type="text"
                    value={quotedLeadTime}
                    onChange={(e) => setQuotedLeadTime(e.target.value)}
                    placeholder="المدة (مثال: ٥ أيام)"
                    className={fieldInputClass(false)}
                  />
                </div>
                <textarea
                  rows={2}
                  value={quoteNote}
                  onChange={(e) => setQuoteNote(e.target.value)}
                  placeholder="ملحوظة للزبون مع السعر (اختياري)"
                  className={fieldInputClass(false)}
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void saveQuote(req._id, 'quoted')}
                    className="min-h-11 rounded-[14px] bg-maroon px-4 text-sm font-bold text-white"
                  >
                    إرسال السعر للزبون
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void saveQuote(req._id, 'rejected')}
                    className="min-h-11 rounded-[14px] bg-danger-bg px-4 text-sm font-bold text-danger"
                  >
                    رفض
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="min-h-11 rounded-[14px] border border-border-strong px-4 text-sm font-semibold text-ink"
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => startQuote(req)}
                  className="min-h-11 rounded-[14px] border border-border-strong bg-surface px-4 text-sm font-semibold text-maroon hover:border-maroon hover:bg-surface-blush"
                >
                  {req.status === 'quoted' ? 'تعديل السعر وإعادة إرساله' : 'تسعير وإرسال للزبون'}
                </button>
                <a
                  href={whatsappQuoteUrl(req)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center rounded-[14px] border border-success/40 bg-success-bg px-4 text-sm font-bold text-success hover:border-success"
                >
                  إرسال على واتساب
                </a>
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
