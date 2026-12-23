import { Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ApiError, apiFetch, type ApiCategory, type ApiProduct } from '../api/client';
import { FilterChips, type FilterChipOption } from '../components/FilterChips';
import { ProductCard } from '../components/ProductCard';
import { STORE_CONFIG } from '../data/seed';

export function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') || 'all';
  const initialQuery = searchParams.get('q') ?? '';

  const [category, setCategory] = useState<string>(initialCategory);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [query, setQuery] = useState(initialQuery);
  const [products, setProducts] = useState<ApiProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<{ categories: ApiCategory[] }>('/api/categories')
      .then((res) => {
        if (!active) return;
        setCategories(res.categories);
      })
      .catch(() => {
        // Keep fallback "الكل" chip if categories request fails
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (category !== 'all') params.set('category', category);
    if (query.trim()) params.set('q', query.trim());
    const qs = params.toString() ? `?${params.toString()}` : '';

    apiFetch<{ products: ApiProduct[] }>(`/api/products${qs}`)
      .then((res) => {
        if (!active) return;
        setProducts(res.products);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'تعذر تحميل المنتجات حاليا.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [category, query]);

  const filterOptions: FilterChipOption<string>[] = [
    { value: 'all', label: 'الكل' },
    ...categories.map((cat) => ({ value: cat.slug, label: cat.name })),
  ];

  const handleCategoryChange = (next: string) => {
    setLoading(true);
    setCategory(next);
    const params = new URLSearchParams(searchParams);
    if (next === 'all') {
      params.delete('category');
    } else {
      params.set('category', next);
    }
    setSearchParams(params, { replace: true });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mb-6 space-y-2">
        <h1 className="text-3xl font-extrabold text-ink">المتجر</h1>
        <p className="text-sm text-muted sm:text-base">
          كل المنتجات تصنع عند الطلب داخل {STORE_CONFIG.city}.
        </p>
      </div>

      {/* Filters & Search */}
      <div className="mb-6 flex flex-col gap-4 rounded-[18px] border border-border bg-surface p-4 shadow-[var(--shadow-card)] lg:flex-row lg:items-center lg:justify-between">
        <FilterChips
          options={filterOptions}
          selected={category}
          onSelect={handleCategoryChange}
          ariaLabel="تصفية حسب الفئة"
        />

        <div className="relative w-full lg:max-w-xs">
          <label htmlFor="shop-search" className="sr-only">
            البحث في المنتجات
          </label>
          <Search
            className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            id="shop-search"
            type="search"
            value={query}
            onChange={(e) => {
              setLoading(true);
              setQuery(e.target.value);
            }}
            placeholder="البحث باسم المنتج..."
            className="min-h-11 w-full rounded-[16px] border border-border-strong bg-cream pe-10 ps-10 text-base text-ink placeholder:text-muted/80"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setQuery('');
              }}
              aria-label="مسح البحث"
              className="touch-target absolute end-0 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center text-muted hover:text-maroon"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="mb-6 rounded-[16px] border border-danger/25 bg-danger-bg p-4 text-sm font-medium text-danger">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="aspect-[3/4] animate-pulse rounded-[18px] border border-border bg-surface-warm"
            />
          ))}
        </div>
      ) : products.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product._id} product={product} />
          ))}
        </div>
      ) : (
        <div className="rounded-[18px] border border-border bg-surface px-5 py-12 text-center shadow-[var(--shadow-card)]">
          <h2 className="text-lg font-bold text-ink">لا توجد منتجات مطابقة للبحث</h2>
          <p className="mt-1 text-sm text-muted">يمكن تجربة كلمة بحث أخرى أو عرض جميع المنتجات.</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setQuery('');
              handleCategoryChange('all');
            }}
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-[16px] bg-maroon px-5 text-sm font-bold text-white hover:bg-maroon-dark"
          >
            إعادة ضبط التصفية
          </button>
        </div>
      )}
    </div>
  );
}
