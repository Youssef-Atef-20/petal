import { Check, Clock, ShieldCheck, ShoppingBag } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, apiFetch, type ApiProduct } from '../api/client';
import { FormField } from '../components/FormField';
import { Price } from '../components/Price';
import { QuantitySelector } from '../components/QuantitySelector';
import { addItem, type SelectedOptionSummary } from '../store/cartSlice';
import { useAppDispatch } from '../store/hooks';
import { fieldInputClass, formatLeadTime, optimizeImageUrl } from '../utils/format';

export function ProductDetailPage() {
  const { slug } = useParams();
  const dispatch = useAppDispatch();

  const [product, setProduct] = useState<ApiProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [storeOpen, setStoreOpen] = useState(true);

  const [selectedImage, setSelectedImage] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [selectValues, setSelectValues] = useState<Record<string, string>>({});
  const [textValues, setTextValues] = useState<Record<string, string>>({});
  const [textErrors, setTextErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!slug) return;
    let active = true;
    Promise.all([
      apiFetch<{ product: ApiProduct }>(`/api/products/${encodeURIComponent(slug)}`),
      apiFetch<{ settings: { storeOpen: boolean } }>('/api/settings').catch(() => ({
        settings: { storeOpen: true },
      })),
    ])
      .then(([pRes, sRes]) => {
        if (!active) return;
        const p = pRes.product;
        setProduct(p);
        setStoreOpen(sRes.settings.storeOpen);
        const defaults: Record<string, string> = {};
        p.modifications.forEach((group) => {
          if (group.type === 'select' && group.choices[0]) {
            defaults[group.id] = group.choices[0].id;
          }
        });
        setSelectValues(defaults);
        setSelectedImage(0);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'تعذر تحميل تفاصيل المنتج.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const computed = useMemo(() => {
    if (!product) return { unitPrice: 0, summaries: [] as SelectedOptionSummary[] };
    let delta = 0;
    const summaries: SelectedOptionSummary[] = [];

    for (const group of product.modifications) {
      if (group.type === 'select' && group.choices.length > 0) {
        const chosen =
          group.choices.find((c) => c.id === selectValues[group.id]) ?? group.choices[0];
        if (chosen) {
          delta += chosen.priceDelta;
          summaries.push({
            groupId: group.id,
            groupName: group.name,
            type: 'select',
            choiceId: chosen.id,
            valueLabel: chosen.label,
            priceDelta: chosen.priceDelta,
          });
        }
      } else if (group.type === 'text') {
        const value = (textValues[group.id] ?? '').trim();
        if (value) {
          summaries.push({
            groupId: group.id,
            groupName: group.name,
            type: 'text',
            valueLabel: value,
            priceDelta: 0,
          });
        }
      }
    }

    return {
      unitPrice: product.basePrice + delta,
      summaries,
    };
  }, [product, selectValues, textValues]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="aspect-square animate-pulse rounded-[20px] bg-surface-warm lg:col-span-6" />
          <div className="h-80 animate-pulse rounded-[20px] bg-surface-warm lg:col-span-6" />
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-ink">{error ?? 'المنتج غير موجود'}</h1>
        <p className="mt-2 text-muted">ربما تم إخفاء هذا المنتج أو تغيير رابطه.</p>
        <Link
          to="/shop"
          className="mt-5 inline-flex min-h-12 items-center justify-center rounded-[16px] bg-maroon px-6 text-base font-bold text-white"
        >
          العودة إلى المتجر
        </Link>
      </div>
    );
  }

  const categoryName =
    typeof product.category === 'object' && product.category
      ? product.category.name
      : 'منتجات Petal';

  const categorySlug =
    typeof product.category === 'object' && product.category
      ? product.category.slug
      : 'all';

  const productionWindow = formatLeadTime(product.leadTimeDaysMin, product.leadTimeDaysMax);
  const images =
    product.images.length > 0
      ? product.images
      : [{ publicId: 'fallback', url: '/images/hero-petal.jpg', alt: product.name }];

  const handleAddToCart = () => {
    const nextTextErrors: Record<string, string> = {};
    for (const group of product.modifications) {
      if (group.type === 'text' && group.required && !(textValues[group.id] ?? '').trim()) {
        nextTextErrors[group.id] = `يرجى كتابة ${group.name} قبل الإضافة للسلة.`;
      }
    }
    setTextErrors(nextTextErrors);
    if (Object.keys(nextTextErrors).length > 0) return;

    const keyParts = computed.summaries
      .map((s) => `${s.groupId}:${s.choiceId ?? s.valueLabel}`)
      .join('|');
    dispatch(
      addItem({
        cartKey: `${product._id}__${keyParts}`,
        productId: product._id,
        slug: product.slug,
        name: product.name,
        image: images[0]?.url ?? '/images/hero-petal.jpg',
        unitPrice: computed.unitPrice,
        quantity,
        productionWindow,
        selectedOptions: computed.summaries,
      }),
    );
    setAddedFeedback(true);
    window.setTimeout(() => setAddedFeedback(false), 2600);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
      <nav aria-label="مسار التنقل" className="mb-4 text-sm text-muted">
        <Link to="/" className="hover:text-maroon">
          الرئيسية
        </Link>{' '}
        /{' '}
        <Link to={`/shop?category=${encodeURIComponent(categorySlug)}`} className="hover:text-maroon">
          {categoryName}
        </Link>{' '}
        / <span className="font-semibold text-ink">{product.name}</span>
      </nav>

      <div className="grid gap-6 lg:grid-cols-12 lg:gap-10">
        {/* Product Images */}
        <div className="space-y-3 lg:col-span-6">
          <div className="aspect-square w-full overflow-hidden rounded-[20px] border border-border bg-surface-warm shadow-[var(--shadow-card)]">
            <img
              src={optimizeImageUrl(images[selectedImage]?.url ?? images[0]?.url ?? '', 900)}
              alt={images[selectedImage]?.alt || product.name}
              width={600}
              height={600}
              decoding="async"
              className="h-full w-full object-cover"
            />
          </div>
          {images.length > 1 && (
            <div className="flex gap-3">
              {images.map((img, idx) => (
                <button
                  key={`${img.publicId}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImage(idx)}
                  aria-label={`عرض الصورة ${idx + 1} للمنتج`}
                  aria-pressed={selectedImage === idx}
                  className={`h-20 w-20 overflow-hidden rounded-[14px] border-2 transition-colors ${selectedImage === idx ? 'border-maroon' : 'border-border'
                    }`}
                >
                  <img
                    src={optimizeImageUrl(img.url, 160)}
                    alt=""
                    width={80}
                    height={80}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Product Info & Modifications */}
        <div className="space-y-5 lg:col-span-6">
          <div className="space-y-2">
            <span className="inline-block rounded-full border border-blush bg-surface-blush px-3 py-1 text-xs font-bold text-maroon">
              صنع عند الطلب — لا يوجد مخزون فوري
            </span>
            <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">{product.name}</h1>
            <Price amount={computed.unitPrice} className="block text-2xl text-maroon sm:text-3xl" />
          </div>

          <p className="text-base leading-relaxed text-ink/90">{product.description}</p>

          <div className="flex items-center gap-2 rounded-[16px] border border-border bg-surface p-3.5 text-sm text-ink">
            <Clock className="h-5 w-5 shrink-0 text-maroon" aria-hidden="true" />
            <span>
              مدة التنفيذ المتوقعة: <strong>{productionWindow}</strong> بعد تأكيد العربون.
            </span>
          </div>

          {/* Modifications */}
          <div className="space-y-4 rounded-[18px] border border-border bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
            {product.modifications.length > 0 && (
              <h2 className="text-base font-bold text-ink">اختيار التعديلات المناسبة</h2>
            )}

            {product.modifications.map((group) =>
              group.type === 'select' && group.choices.length > 0 ? (
                <div key={group.id} className="space-y-2">
                  <p className="text-sm font-semibold text-ink">
                    {group.name}
                    {group.required && <span className="ms-1 text-danger">*</span>}
                  </p>
                  <div className="flex flex-wrap gap-2" role="group" aria-label={group.name}>
                    {group.choices.map((choice) => {
                      const active = selectValues[group.id] === choice.id;
                      return (
                        <button
                          key={choice.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            setSelectValues((prev) => ({ ...prev, [group.id]: choice.id }))
                          }
                          className={`inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border px-4 py-2 text-sm font-semibold transition-colors ${active
                              ? 'border-maroon bg-maroon text-white'
                              : 'border-border-strong bg-cream text-ink hover:border-maroon hover:bg-surface-blush'
                            }`}
                        >
                          <span>{choice.label}</span>
                          {choice.priceDelta > 0 && (
                            <span className={`text-xs font-medium ${active ? 'text-cream' : 'text-maroon'}`}>
                              • زيادة <Price amount={choice.priceDelta} className="font-semibold" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <FormField
                  key={group.id}
                  id={`opt-${group.id}`}
                  label={group.name}
                  required={group.required}
                  error={textErrors[group.id]}
                  helper={
                    group.maxLength
                      ? `حتى ${group.maxLength.toLocaleString('ar-EG')} أحرف`
                      : undefined
                  }
                >
                  <input
                    id={`opt-${group.id}`}
                    type="text"
                    maxLength={group.maxLength}
                    value={textValues[group.id] ?? ''}
                    onChange={(e) => {
                      setTextValues((prev) => ({ ...prev, [group.id]: e.target.value }));
                      if (textErrors[group.id]) {
                        setTextErrors((prev) => ({ ...prev, [group.id]: '' }));
                      }
                    }}
                    placeholder={group.placeholder}
                    className={fieldInputClass(Boolean(textErrors[group.id]))}
                  />
                </FormField>
              ),
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
              <span className="text-sm font-semibold text-ink">الكمية</span>
              <QuantitySelector value={quantity} onChange={setQuantity} itemName={product.name} />
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                disabled={!storeOpen}
                onClick={handleAddToCart}
                className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-[16px] bg-maroon px-6 text-base font-bold text-white transition-colors hover:bg-maroon-dark disabled:cursor-not-allowed disabled:opacity-50"
              >
                {addedFeedback ? (
                  <>
                    <Check className="h-5 w-5" aria-hidden="true" />
                    <span>تمت الإضافة إلى السلة</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                    <span>إضافة إلى السلة</span>
                  </>
                )}
              </button>

              {addedFeedback && (
                <Link
                  to="/cart"
                  className="inline-flex min-h-12 items-center justify-center rounded-[16px] border border-maroon bg-surface-blush px-5 text-sm font-bold text-maroon"
                >
                  عرض السلة
                </Link>
              )}
            </div>
          </div>

          {/* Short Policy Summary */}
          <div className="space-y-2 rounded-[16px] border border-border bg-surface-warm/60 p-4 text-sm text-ink">
            <p className="flex items-center gap-2 font-bold text-maroon">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>ملخص السياسات قبل الطلب</span>
            </p>
            <ul className="list-disc space-y-1 ps-5 text-muted">
              <li>عربون ٥٠٪ عبر إنستاباي قبل بدء التنفيذ، والباقي عند الاستلام.</li>
              <li>الإلغاء قبل بدء التنفيذ: استرداد كامل للعربون. بعد البدء: غير قابل للاسترداد.</li>
              <li>الاستبدال أو الإصلاح فقط في حالة عيب صناعة أو كسر عند التسليم أو منتج خاطئ.</li>
            </ul>
            <Link to="/policies" className="inline-flex min-h-9 items-center font-semibold text-maroon underline">
              التفاصيل الكاملة للسياسات
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
