import { ArrowRight, CheckCircle2, Eye, MessageCircle, PackageCheck, Play, Search, Truck, X, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ApiError, apiFetch, type ApiCustomRequest } from '../../api/client';
import { Price } from '../../components/Price';
import { StatusPill } from '../../components/StatusPill';
import { fieldInputClass } from '../../utils/format';
import type { PillTone } from '../../utils/orderStatus';
import { customRequestWhatsappUrl } from '../../utils/orderWhatsapp';

const STATUS_LABELS: Record<ApiCustomRequest['status'], string> = {
  new: 'جديد',
  quoted: 'تم التسعير وبانتظار رد الزبون',
  accepted: 'بانتظار العربون',
  rejected: 'مرفوض',
  deposit_confirmed: 'تم تأكيد العربون',
  in_production: 'قيد التنفيذ',
  ready: 'جاهز للتوصيل',
  out_for_delivery: 'خرج للتوصيل',
  delivered: 'تم التسليم',
  cancelled: 'ملغي',
};

const STATUS_TONES: Record<ApiCustomRequest['status'], PillTone> = {
  new: 'amber',
  quoted: 'orange',
  accepted: 'orange',
  rejected: 'danger',
  deposit_confirmed: 'success',
  in_production: 'purple',
  ready: 'teal',
  out_for_delivery: 'info',
  delivered: 'success',
  cancelled: 'danger',
};

type CustomTransition =
  | 'quoted'
  | 'rejected'
  | 'deposit_confirmed'
  | 'in_production'
  | 'ready'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export function AdminCustomRequestsPage() {
  const [requests, setRequests] = useState<ApiCustomRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [quotedPrice, setQuotedPrice] = useState('');
  const [quotedDeposit, setQuotedDeposit] = useState('');
  const [quotedLeadTime, setQuotedLeadTime] = useState('');
  const [quoteNote, setQuoteNote] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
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

  const selected = requests.find((req) => req._id === selectedId) ?? null;

  const startQuote = (req: ApiCustomRequest) => {
    setEditingId(req._id);
    setQuotedPrice(req.quotedPrice !== undefined ? String(req.quotedPrice) : '');
    setQuotedDeposit(req.quotedDeposit !== undefined ? String(req.quotedDeposit) : '');
    setQuotedLeadTime(req.quotedLeadTime ?? '');
    setQuoteNote(req.quoteNote ?? '');
  };

  const saveQuote = async (id: string, status: CustomTransition) => {
    if (status === 'quoted') {
      const priceNum = Number(quotedPrice);
      const depositNum = Number(quotedDeposit);
      if (!quotedPrice || Number.isNaN(priceNum) || priceNum <= 0) {
        setError('يرجى إدخال السعر المقترح بشكل صحيح قبل الإرسال للعميل.');
        return;
      }
      if (!quotedDeposit || Number.isNaN(depositNum) || depositNum <= 0) {
        setError('يرجى إدخال مبلغ العربون المطلوب قبل الإرسال للعميل.');
        return;
      }
    }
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


  if (selected) {
    const req = selected;
    const depositPaid = req.depositPaid ?? 0;
    const remainder =
      req.quotedPrice !== undefined ? Math.max(0, req.quotedPrice - depositPaid) : undefined;

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedId(null);
                setEditingId(null);
              }}
              aria-label="العودة إلى قائمة طلبات التصميم الخاص"
              className="touch-target inline-flex h-11 w-11 items-center justify-center rounded-[14px] border border-border-strong bg-surface text-ink hover:border-maroon"
            >
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </button>
            <div>
              <p className="text-xs text-muted">
                تفاصيل طلب التصميم الخاص
                {req.requestCode && (
                  <span dir="ltr" className="ms-2 font-bold text-maroon">
                    {req.requestCode}
                  </span>
                )}
              </p>
              <h1 className="text-2xl font-extrabold text-maroon">{req.customerName}</h1>
            </div>
          </div>
          <StatusPill label={STATUS_LABELS[req.status]} tone={STATUS_TONES[req.status]} />
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-[14px] border border-danger/25 bg-danger-bg p-3 text-sm font-semibold text-danger"
          >
            {error}
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <section className="space-y-2 rounded-[18px] border border-border bg-surface p-5 shadow-[var(--shadow-card)]">
              <h2 className="text-base font-bold text-ink">بيانات العميل</h2>
              <p className="text-sm text-ink">الاسم: {req.customerName}</p>
              <p className="text-sm text-ink">
                الهاتف: <span dir="ltr">{req.mobile}</span>
              </p>
              <p className="text-sm text-ink">
                تاريخ الطلب:{' '}
                {new Date(req.createdAt).toLocaleString('ar-EG', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </p>
              <p className="text-sm font-semibold text-muted">
                {req.customerId
                  ? 'عنده حساب، السعر هيوصله في الإشعارات وحسابه'
                  : 'ضيف من غير حساب، ابعت السعر على واتساب'}
              </p>
            </section>

            <section className="space-y-3 rounded-[18px] border border-border bg-surface p-5 shadow-[var(--shadow-card)]">
              <h2 className="text-base font-bold text-ink">وصف التصميم المطلوب</h2>
              <p className="text-sm leading-relaxed text-ink">{req.description}</p>
              {req.referenceImageUrls.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {req.referenceImageUrls.map((url, idx) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="block h-24 w-24 overflow-hidden rounded-[12px] border border-border"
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
            </section>
          </div>

          <div className="space-y-4 lg:col-span-5">
            <section className="space-y-3 rounded-[18px] border border-border bg-surface p-5 shadow-[var(--shadow-card)]">
              <h2 className="text-base font-bold text-ink">المبالغ وحالة العربون</h2>
              {req.quotedPrice !== undefined ? (
                <>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted">السعر المقترح</span>
                    <Price amount={req.quotedPrice} className="text-ink" />
                  </div>
                  {req.quotedDeposit !== undefined && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted">العربون المطلوب عبر إنستاباي</span>
                      <Price amount={req.quotedDeposit} className="text-maroon" />
                    </div>
                  )}
                  <div className="flex justify-between text-sm">
                    <span className="text-muted">العربون المدفوع</span>
                    <Price amount={depositPaid} className="text-success" />
                  </div>
                  {remainder !== undefined && (
                    <div className="flex justify-between border-t border-border pt-2 text-sm">
                      <span className="text-muted">المتبقي عند الاستلام</span>
                      <Price amount={remainder} className="text-ink" />
                    </div>
                  )}
                  {req.quotedLeadTime && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted">مدة التنفيذ</span>
                      <span className="font-semibold text-ink">{req.quotedLeadTime}</span>
                    </div>
                  )}
                  {req.quoteNote && (
                    <p className="rounded-[14px] border border-blush bg-surface-blush p-3 text-sm text-ink">
                      ملحوظة للزبون: {req.quoteNote}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-muted">
                  لسه ما اتسعرش. حدد السعر والعربون والمدة من الخطوة التالية.
                </p>
              )}
            </section>

            <section className="space-y-3 rounded-[18px] border border-border bg-surface p-5 shadow-[var(--shadow-card)]">
              <h2 className="text-base font-bold text-ink">الخطوة التالية</h2>

              {editingId === req._id ? (
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="space-y-1 text-sm font-semibold text-ink">
                      السعر (ج.م.)
                      <input
                        type="number"
                        min={0}
                        value={quotedPrice}
                        onChange={(e) => {
                          const val = e.target.value;
                          const prevSuggested = quotedPrice ? String(Math.ceil(Number(quotedPrice) * 0.5)) : '';
                          setQuotedPrice(val);
                          if (!quotedDeposit || quotedDeposit === prevSuggested) {
                            const num = Number(val);
                            setQuotedDeposit(num > 0 ? String(Math.ceil(num * 0.5)) : '');
                          }
                        }}
                        placeholder="مثال: 300"
                        className={fieldInputClass(false)}
                      />
                    </label>
                    <label className="space-y-1 text-sm font-semibold text-ink">
                      العربون (ج.م.)
                      <input
                        type="number"
                        min={0}
                        value={quotedDeposit}
                        onChange={(e) => setQuotedDeposit(e.target.value)}
                        placeholder="مثال: ١٥٠"
                        className={fieldInputClass(false)}
                      />
                    </label>
                    <label className="space-y-1 text-sm font-semibold text-ink">
                      مدة التنفيذ
                      <input
                        type="text"
                        value={quotedLeadTime}
                        onChange={(e) => setQuotedLeadTime(e.target.value)}
                        placeholder="مثال: ٥ أيام"
                        className={fieldInputClass(false)}
                      />
                    </label>
                  </div>
                  <textarea
                    rows={2}
                    value={quoteNote}
                    onChange={(e) => setQuoteNote(e.target.value)}
                    placeholder="ملحوظة للزبون مع السعر (اختياري)"
                    className={fieldInputClass(false)}
                  />
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void saveQuote(req._id, 'quoted')}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-maroon px-4 text-sm font-bold text-white hover:bg-maroon-dark disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>إرسال السعر للزبون</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="inline-flex min-h-12 w-full items-center justify-center rounded-[16px] border border-border-strong bg-surface px-4 text-sm font-semibold text-ink hover:border-maroon"
                  >
                    إلغاء
                  </button>
                </div>
              ) : (
                <>
                  {(req.status === 'new' || req.status === 'quoted') && (
                    <button
                      type="button"
                      onClick={() => startQuote(req)}
                      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-maroon px-4 text-sm font-bold text-white hover:bg-maroon-dark"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {req.status === 'quoted' ? 'تعديل السعر وإعادة إرساله' : 'تسعير وإرسال للزبون'}
                      </span>
                    </button>
                  )}
                  {req.status === 'accepted' && (
                    <>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void saveQuote(req._id, 'deposit_confirmed')}
                        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-maroon px-4 text-sm font-bold text-white hover:bg-maroon-dark disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>تسجيل استلام العربون</span>
                      </button>
                      <p className="text-center text-xs text-muted">
                        يرجى تسجيل استلام العربون أولا قبل بدء التنفيذ.
                      </p>
                    </>
                  )}
                  {req.status === 'deposit_confirmed' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void saveQuote(req._id, 'in_production')}
                      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-maroon px-4 text-sm font-bold text-white hover:bg-maroon-dark disabled:opacity-50"
                    >
                      <Play className="h-4 w-4" aria-hidden="true" />
                      <span>بدء التنفيذ</span>
                    </button>
                  )}
                  {req.status === 'in_production' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void saveQuote(req._id, 'ready')}
                      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-maroon px-4 text-sm font-bold text-white hover:bg-maroon-dark disabled:opacity-50"
                    >
                      <PackageCheck className="h-4 w-4" aria-hidden="true" />
                      <span>تحديد كجاهز للتوصيل</span>
                    </button>
                  )}
                  {req.status === 'ready' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void saveQuote(req._id, 'out_for_delivery')}
                      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-maroon px-4 text-sm font-bold text-white hover:bg-maroon-dark disabled:opacity-50"
                    >
                      <Truck className="h-4 w-4" aria-hidden="true" />
                      <span>خرج للتوصيل</span>
                    </button>
                  )}
                  {req.status === 'out_for_delivery' && (
                    <>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void saveQuote(req._id, 'delivered')}
                        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-success px-4 text-sm font-bold text-white disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>تم التسليم</span>
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void saveQuote(req._id, 'ready')}
                        className="inline-flex min-h-12 w-full items-center justify-center rounded-[16px] border border-border-strong bg-surface px-4 text-sm font-semibold text-ink hover:border-maroon disabled:opacity-50"
                      >
                        تعذر التسليم (إرجاع لجاهز)
                      </button>
                    </>
                  )}
                  {req.status === 'delivered' && (
                    <p className="rounded-[14px] bg-success-bg p-3 text-center text-sm font-semibold text-success">
                      تم تسليم هذا الطلب للعميل بنجاح.
                    </p>
                  )}
                  <a
                    href={customRequestWhatsappUrl(req)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] border border-success/40 bg-success-bg px-4 text-sm font-bold text-success hover:border-success"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    <span>إرسال تحديث الحالة على واتساب</span>
                  </a>
                  {req.status === 'new' && (
                    <p className="text-center text-xs text-muted">
                      بعد إرسال السعر، الزبون يقدر يوافق أو يرفض من حسابه، وهيوصلك إشعار بقراره.
                    </p>
                  )}
                  {req.status === 'quoted' && (
                    <p className="text-center text-xs text-muted">
                      السعر اتبعت وبانتظار رد الزبون بالموافقة أو الرفض.
                    </p>
                  )}
                  {(req.status === 'new' || req.status === 'quoted') && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void saveQuote(req._id, 'rejected')}
                      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] border border-danger/30 bg-danger-bg px-4 text-sm font-bold text-danger disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      <span>رفض الطلب</span>
                    </button>
                  )}
                  {['accepted', 'deposit_confirmed', 'in_production', 'ready'].includes(
                    req.status,
                  ) && (
                    <>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void saveQuote(req._id, 'cancelled')}
                        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[16px] border border-danger/30 bg-danger-bg px-4 text-sm font-bold text-danger disabled:opacity-50"
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>إلغاء الطلب</span>
                      </button>
                      <p className="text-center text-xs text-muted">
                        {req.status === 'accepted'
                          ? 'الإلغاء قبل بدء التنفيذ يتيح استرداد العربون كاملا.'
                          : 'تنبيه: بدأ التنفيذ بالفعل، لذا العربون غير قابل للاسترداد.'}
                      </p>
                    </>
                  )}
                </>
              )}
            </section>
          </div>
        </div>
      </div>
    );
  }

  const filteredRequests = requests.filter((req) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (req.requestCode ?? '').toLowerCase().includes(q) ||
      req.customerName.toLowerCase().includes(q) ||
      req.mobile.toLowerCase().includes(q) ||
      req.description.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">طلبات التصميم الخاص</h1>
          <p className="mt-1 text-sm text-muted">
            مراجعة أفكار التصميم الخاص وتحديد السعر والعربون ومدة التنفيذ قبل التأكيد.
          </p>
        </div>

        <div className="relative w-full sm:max-w-xs">
          <label htmlFor="admin-custom-search" className="sr-only">
            البحث برقم الطلب أو العميل
          </label>
          <Search
            className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            id="admin-custom-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="البحث برقم الطلب أو الاسم أو الموبايل..."
            className="min-h-11 w-full rounded-[16px] border border-border-strong bg-surface pe-10 ps-10 text-sm text-ink placeholder:text-muted/80"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="مسح البحث"
              className="touch-target absolute end-0 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center text-muted hover:text-maroon"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {loading && <p className="text-sm text-muted">جار التحميل...</p>}
      {error && (
        <div
          role="alert"
          className="rounded-[14px] border border-danger/25 bg-danger-bg p-4 text-sm text-danger"
        >
          {error}
        </div>
      )}
      {!loading && !error && filteredRequests.length === 0 && (
        <p className="rounded-[18px] border border-border bg-surface p-6 text-sm text-muted">
          {searchQuery.trim()
            ? 'لا توجد طلبات مطابقة لنتيجة البحث.'
            : 'لا توجد طلبات تصميم خاص حاليا.'}
        </p>
      )}

      {filteredRequests.length > 0 && (
        <>
          <div className="space-y-3 md:hidden">
            {filteredRequests.map((req) => (
              <article
                key={req._id}
                className="space-y-3 rounded-[18px] border border-border bg-surface p-4 shadow-[var(--shadow-card)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    {req.requestCode && (
                      <p dir="ltr" className="text-start text-xs font-extrabold text-maroon">
                        {req.requestCode}
                      </p>
                    )}
                    <p className="text-base font-extrabold text-ink">{req.customerName}</p>
                    <p dir="ltr" className="text-start text-sm text-muted">
                      {req.mobile}
                    </p>
                  </div>
                  <StatusPill label={STATUS_LABELS[req.status]} tone={STATUS_TONES[req.status]} />
                </div>
                <p className="line-clamp-2 text-sm text-ink">{req.description}</p>
                <div className="flex items-center justify-between border-t border-border pt-3">
                  <div className="text-sm">
                    <span className="text-muted">السعر: </span>
                    {req.quotedPrice !== undefined ? (
                      <Price amount={req.quotedPrice} className="text-ink" />
                    ) : (
                      <span className="font-semibold text-ink">لسه ما اتسعرش</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedId(req._id)}
                    className="touch-target inline-flex min-h-11 items-center gap-1.5 rounded-[14px] bg-maroon px-4 text-sm font-bold text-white"
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    <span>فتح الطلب</span>
                  </button>
                </div>
              </article>
            ))}
          </div>

          <div className="hidden overflow-x-auto rounded-[18px] border border-border bg-surface shadow-[var(--shadow-card)] md:block">
            <table className="w-full min-w-[740px] text-start text-sm">
              <thead className="border-b border-border bg-surface-warm/70 text-ink">
                <tr>
                  <th className="px-4 py-3 text-start font-bold">رقم الطلب</th>
                  <th className="px-4 py-3 text-start font-bold">العميل</th>
                  <th className="px-4 py-3 text-start font-bold">الهاتف</th>
                  <th className="px-4 py-3 text-start font-bold">الحالة</th>
                  <th className="px-4 py-3 text-start font-bold">السعر المقترح</th>
                  <th className="px-4 py-3 text-start font-bold">إجراء</th>
                </tr>
              </thead>
              <tbody>
                {filteredRequests.map((req) => (
                  <tr key={req._id} className="border-b border-border last:border-b-0">
                    <td dir="ltr" className="px-4 py-3 text-start font-bold text-maroon">
                      {req.requestCode ?? '—'}
                    </td>
                    <td className="px-4 py-3 font-semibold text-ink">{req.customerName}</td>
                    <td className="px-4 py-3 text-muted">
                      <span dir="ltr">{req.mobile}</span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill
                        label={STATUS_LABELS[req.status]}
                        tone={STATUS_TONES[req.status]}
                      />
                    </td>
                    <td className="px-4 py-3">
                      {req.quotedPrice !== undefined ? (
                        <Price amount={req.quotedPrice} className="text-ink" />
                      ) : (
                        <span className="text-muted">لسه ما اتسعرش</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setSelectedId(req._id)}
                        className="touch-target inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border border-border-strong bg-surface px-4 text-sm font-bold text-maroon hover:border-maroon hover:bg-surface-blush"
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                        <span>فتح الطلب</span>
                      </button>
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
