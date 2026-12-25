import { ArrowLeft, Gift, ShieldCheck, Sparkles, Truck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ApiError,
  apiFetch,
  type ApiCategory,
  type ApiProductSummary,
} from '../api/client';
import { ProductCard } from '../components/ProductCard';
import { STORE_CONFIG } from '../data/seed';
import { buildImageSrcSet, optimizeImageUrl, toArabicIndic } from '../utils/format';

interface CategoryCardItem {
  _id: string;
  name: string;
  slug: string;
  description: string;
  productCount: number;
  imageUrl: string;
  imageSrcSet?: string;
  imageAlt: string;
}

const FALLBACK_CATEGORY_DESCRIPTION = 'قطع يدوية وهدايا تنفذ عند الطلب بعناية.';

export function HomePage() {
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [products, setProducts] = useState<ApiProductSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const loadCatalog = useCallback(async () => {
    return Promise.all([
      apiFetch<{ categories: ApiCategory[] }>('/api/categories'),
      apiFetch<{ products: ApiProductSummary[] }>('/api/products'),
    ]);
  }, []);

  useEffect(() => {
    let active = true;
    loadCatalog()
      .then(([catRes, prodRes]) => {
        if (!active) return;
        setCategories(catRes.categories);
        setProducts(prodRes.products);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof ApiError
            ? err.message
            : 'تعذر تحميل المنتجات الآن، حاول تحديث الصفحة.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadCatalog, reloadKey]);

  const productsByCategory = new Map<string, ApiProductSummary[]>();
  for (const product of products) {
    const catId =
      typeof product.category === 'object' && product.category
        ? product.category._id
        : typeof product.category === 'string'
          ? product.category
          : '';
    if (!catId) continue;
    const list = productsByCategory.get(catId);
    if (list) {
      list.push(product);
    } else {
      productsByCategory.set(catId, [product]);
    }
  }

  const categoryCards: CategoryCardItem[] = [];
  for (const cat of categories) {
    const catProducts = productsByCategory.get(cat._id);
    if (!catProducts || catProducts.length === 0) continue;
    const firstProduct = catProducts[0];
    const rawUrl = firstProduct?.images[0]?.url || '/images/hero-petal-480.webp';
    categoryCards.push({
      _id: cat._id,
      name: cat.name,
      slug: cat.slug,
      description: cat.description?.trim() || FALLBACK_CATEGORY_DESCRIPTION,
      productCount: catProducts.length,
      imageUrl: optimizeImageUrl(rawUrl, 600),
      imageSrcSet: buildImageSrcSet(rawUrl),
      imageAlt: firstProduct?.images[0]?.alt || cat.name,
    });
  }

  const featuredProducts = products.slice(0, 8);

  return (
    <div className="w-full">
      {/* Hero Section */}
      <section className="mx-auto max-w-7xl px-4 pb-10 pt-5 sm:px-6 sm:pt-8 lg:px-8">
        <div className="grid items-center gap-6 overflow-hidden rounded-[20px] border border-border bg-surface shadow-[var(--shadow-card)] lg:grid-cols-12">
          <div className="space-y-4 p-5 sm:p-8 lg:col-span-6 lg:p-10">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blush bg-surface-blush px-3 py-1 text-xs font-semibold text-maroon">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>صنع يدوي عند الطلب • {STORE_CONFIG.city}</span>
            </span>

            <h1 className="text-3xl font-extrabold leading-[1.3] text-ink sm:text-4xl lg:text-5xl">
              لمسة هادئة لهداياك وقطعك اليدوية
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-muted">
              قطع يدوية رقيقة وهدايا مميزة، تنفذ عند الطلب بعد التأكيد داخل المنصورة، مع
              تغليف هدايا أنيق وبطاقة إهداء مجانية.
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                to="/shop"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[16px] bg-maroon px-6 text-base font-bold text-white transition-colors hover:bg-maroon-dark"
              >
                <span>تصفح المتجر</span>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/custom-design"
                className="inline-flex min-h-12 items-center justify-center rounded-[16px] border border-border-strong bg-cream px-5 text-base font-semibold text-ink transition-colors hover:border-maroon hover:bg-surface-blush"
              >
                طلب تصميم خاص
              </Link>
            </div>
          </div>

          <div className="relative aspect-[16/10] w-full overflow-hidden bg-surface-warm lg:col-span-6 lg:aspect-auto lg:h-full lg:min-h-[420px]">
            <img
              src="/images/hero-petal-960.webp"
              srcSet="/images/hero-petal-480.webp 480w, /images/hero-petal-720.webp 720w, /images/hero-petal-960.webp 960w"
              sizes="(max-width: 1023px) calc(100vw - 32px), 50vw"
              width={960}
              height={600}
              fetchPriority="high"
              decoding="async"
              alt="تشكيلة قطع يدوية وهدايا من Petal على قماش كريمي"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      {error && (
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-danger/25 bg-danger-bg p-4 text-sm font-medium text-danger"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setError(null);
                setReloadKey((k) => k + 1);
              }}
              className="min-h-11 rounded-[12px] border border-danger/40 bg-surface px-4 text-sm font-bold text-danger hover:bg-danger-bg"
            >
              إعادة المحاولة
            </button>
          </div>
        </div>
      )}

      {/* Dynamic Categories Section */}
      {!error && (loading || categoryCards.length > 0) && (
        <section data-reveal className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-2xl font-bold text-ink">أقسام المتجر</h2>
              <p className="text-sm text-muted">تصفح الأقسام المتاحة واختر ما يناسب ذوقك أو هديتك.</p>
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-[220px] animate-pulse rounded-[18px] border border-border bg-surface-warm sm:h-[240px]"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {categoryCards.map((cat) => (
                <Link
                  key={cat._id}
                  to={`/shop?category=${encodeURIComponent(cat.slug)}`}
                  className="group relative flex h-[220px] overflow-hidden rounded-[18px] border border-border bg-surface shadow-[var(--shadow-card)] sm:h-[240px]"
                >
                  <img
                    src={cat.imageUrl}
                    srcSet={cat.imageSrcSet}
                    sizes="(max-width: 639px) calc(100vw - 32px), (max-width: 1023px) 50vw, 33vw"
                    width={600}
                    height={600}
                    loading="lazy"
                    decoding="async"
                    alt={cat.imageAlt}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/30 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                    <span className="inline-block rounded-full bg-cream/95 px-2.5 py-0.5 text-xs font-bold text-maroon">
                      {toArabicIndic(cat.productCount)} منتجات
                    </span>
                    <h3 className="mt-2 text-2xl font-extrabold">{cat.name}</h3>
                    <p className="mt-1 line-clamp-2 text-sm text-cream/95">{cat.description}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Dynamic Featured Products Grid */}
      {!error && (
        <section data-reveal className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold text-ink">مختارات من المتجر</h2>
              <p className="text-sm text-muted">جميع القطع تصنع عند الطلب داخل المنصورة.</p>
            </div>
            <Link
              to="/shop"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-[16px] border border-border-strong bg-surface px-4 text-sm font-semibold text-maroon hover:border-maroon hover:bg-surface-blush"
            >
              <span>عرض الكل</span>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="flex flex-col overflow-hidden rounded-[18px] border border-border bg-surface shadow-[var(--shadow-card)]"
                >
                  <div className="aspect-square w-full animate-pulse bg-surface-warm" />
                  <div className="flex flex-col gap-2 p-3 sm:p-4">
                    <div className="h-3 w-20 animate-pulse rounded bg-surface-warm" />
                    <div className="h-5 w-4/5 animate-pulse rounded bg-surface-warm" />
                    <div className="mt-2 flex items-center justify-between pt-2">
                      <div className="h-5 w-16 animate-pulse rounded bg-surface-warm" />
                      <div className="h-3 w-14 animate-pulse rounded bg-surface-warm" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : featuredProducts.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {featuredProducts.map((product) => (
                <ProductCard key={product._id} product={product} />
              ))}
            </div>
          ) : (
            <div className="rounded-[18px] border border-border bg-surface p-6 text-center shadow-[var(--shadow-card)] sm:p-8">
              <p className="text-base font-bold text-ink">لا توجد منتجات منشورة حاليا.</p>
              <p className="mt-1 text-sm text-muted">
                يمكن إرسال فكرة أو تصميم خاص لتنفيذه عند الطلب.
              </p>
              <Link
                to="/custom-design"
                className="mt-4 inline-flex min-h-11 items-center justify-center rounded-[16px] bg-maroon px-5 text-sm font-bold text-white hover:bg-maroon-dark"
              >
                طلب تصميم خاص
              </Link>
            </div>
          )}
        </section>
      )}

      {/* How It Works & Honest Policies */}
      <section data-reveal className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="rounded-[20px] border border-border bg-surface p-5 shadow-[var(--shadow-card)] sm:p-8">
          <h2 className="text-2xl font-bold text-ink">كيف يتم الطلب من Petal؟</h2>
          <p className="mt-1 text-sm text-muted">خطوات بسيطة وواضحة من الاختيار حتى الاستلام.</p>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <div className="rounded-[16px] border border-border bg-cream p-4">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-[14px] bg-surface-blush text-maroon">
                <Gift className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-bold text-ink">١. اختيار القطعة والتعديل</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">
                تحديد اللون أو المقاس أو الاسم، مع إمكانية إضافة تغليف الهدية ورسالة الإهداء المجانية في السلة.
              </p>
            </div>

            <div className="rounded-[16px] border border-border bg-cream p-4">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-[14px] bg-surface-blush text-maroon">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-bold text-ink">٢. تأكيد واتساب وعربون ٥٠٪</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">
                إرسال ملخص الطلب عبر واتساب لتأكيد المدة، ثم تحويل العربون عبر إنستاباي لبدء التصنيع.
              </p>
            </div>

            <div className="rounded-[16px] border border-border bg-cream p-4">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-[14px] bg-surface-blush text-maroon">
                <Truck className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-bold text-ink">٣. توصيل منزلي داخل المنصورة</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">
                متابعة حالة الطلب برقم الطلب ورقم الهاتف، ودفع المبلغ المتبقي عند الاستلام.
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-blush bg-surface-blush p-4">
            <p className="text-sm font-medium text-ink">
              الشفافية أولا: لا نعرض تقييمات أو آراء وهمية قبل استلام أول طلبات حقيقية وموافقة أصحابها.
            </p>
            <Link
              to="/policies"
              className="inline-flex min-h-11 items-center justify-center rounded-[16px] bg-maroon px-4 text-sm font-bold text-white hover:bg-maroon-dark"
            >
              قراءة السياسات كاملة
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
