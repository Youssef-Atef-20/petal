import { Edit3, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ApiError,
  apiFetch,
  uploadToCloudinarySigned,
  type ApiCategory,
  type ApiProduct,
} from '../../api/client';
import { FormField } from '../../components/FormField';
import { Price } from '../../components/Price';
import { StatusPill } from '../../components/StatusPill';
import { fieldInputClass } from '../../utils/format';

interface ProductFormState {
  id?: string;
  name: string;
  slug: string;
  category: string;
  line: 'accessory' | 'mug';
  shortDescription: string;
  description: string;
  basePrice: string;
  badge: string;
  leadTimeDaysMin: string;
  leadTimeDaysMax: string;
  active: boolean;
  images: Array<{ publicId: string; url: string; alt: string }>;
}

const EMPTY_FORM: ProductFormState = {
  name: '',
  slug: '',
  category: '',
  line: 'accessory',
  shortDescription: '',
  description: '',
  basePrice: '150',
  badge: 'صنع عند الطلب',
  leadTimeDaysMin: '3',
  leadTimeDaysMax: '5',
  active: true,
  images: [],
};

export function AdminProductsPage() {
  const [products, setProducts] = useState<ApiProduct[]>([]);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ApiProduct | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = async () => {
    try {
      const [pRes, cRes] = await Promise.all([
        apiFetch<{ products: ApiProduct[] }>('/api/admin/products'),
        apiFetch<{ categories: ApiCategory[] }>('/api/admin/categories'),
      ]);
      setProducts(pRes.products);
      setCategories(cRes.categories);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر تحميل المنتجات.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<{ products: ApiProduct[] }>('/api/admin/products'),
      apiFetch<{ categories: ApiCategory[] }>('/api/admin/categories'),
    ])
      .then(([pRes, cRes]) => {
        if (!active) return;
        setProducts(pRes.products);
        setCategories(cRes.categories);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'تعذر تحميل المنتجات.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const openCreate = () => {
    setForm({
      ...EMPTY_FORM,
      category: categories[0]?._id ?? '',
    });
    setFormOpen(true);
    setSuccessMsg(null);
    setError(null);
  };

  const openEdit = (product: ApiProduct) => {
    const categoryId =
      typeof product.category === 'object' && product.category
        ? product.category._id
        : String(product.category ?? categories[0]?._id ?? '');
    setForm({
      id: product._id,
      name: product.name,
      slug: product.slug,
      category: categoryId,
      line: product.line,
      shortDescription: product.shortDescription,
      description: product.description,
      basePrice: String(product.basePrice),
      badge: product.badge ?? '',
      leadTimeDaysMin: String(product.leadTimeDaysMin),
      leadTimeDaysMax: String(product.leadTimeDaysMax),
      active: product.active,
      images: product.images,
    });
    setFormOpen(true);
    setSuccessMsg(null);
    setError(null);
  };

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const uploaded = await uploadToCloudinarySigned(file, '/api/admin/uploads/sign', 'product');
      setForm((prev) => ({
        ...prev,
        images: [...prev.images, { ...uploaded, alt: prev.name || 'صورة منتج' }],
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر رفع الصورة.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const price = Number(form.basePrice);
    if (!form.name.trim() || !form.slug.trim() || !form.category || Number.isNaN(price) || price < 0) {
      setError('يرجى إدخال اسم المنتج والرابط المختصر والفئة والسعر بشكل صحيح.');
      return;
    }

    setSaving(true);
    const payload = {
      name: form.name.trim(),
      slug: form.slug.trim().toLowerCase(),
      category: form.category,
      line: form.line,
      shortDescription: form.shortDescription.trim(),
      description: form.description.trim(),
      basePrice: price,
      badge: form.badge.trim() || undefined,
      leadTimeDaysMin: Math.max(1, Number(form.leadTimeDaysMin) || 3),
      leadTimeDaysMax: Math.max(1, Number(form.leadTimeDaysMax) || 5),
      active: form.active,
      images: form.images,
    };

    try {
      if (form.id) {
        await apiFetch(`/api/admin/products/${form.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setSuccessMsg('تم تحديث بيانات المنتج بنجاح.');
      } else {
        await apiFetch('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setSuccessMsg('تم إضافة المنتج بنجاح.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر حفظ المنتج.');
    } finally {
      setSaving(false);
    }
  };

  const toggleProductActive = async (product: ApiProduct) => {
    setError(null);
    try {
      await apiFetch(`/api/admin/products/${product._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !product.active }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر تغيير حالة المنتج.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(
        `/api/admin/products/${deleteTarget._id}`,
        { method: 'DELETE' },
      );
      setProducts((prev) => prev.filter((p) => p._id !== deleteTarget._id));
      setSuccessMsg(res.message || `تم حذف «${deleteTarget.name}» بنجاح.`);
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر حذف المنتج، يرجى المحاولة مرة أخرى.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">المنتجات</h1>
          <p className="mt-1 text-sm text-muted">إضافة منتجات جديدة أو تعديل الأسعار والصور.</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-[16px] bg-maroon px-4 text-sm font-bold text-white hover:bg-maroon-dark"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>إضافة منتج جديد</span>
        </button>
      </div>

      {successMsg && (
        <div role="status" className="rounded-[14px] border border-success/25 bg-success-bg p-3 text-sm font-semibold text-success">
          {successMsg}
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-[14px] border border-danger/25 bg-danger-bg p-3 text-sm font-semibold text-danger">
          {error}
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-[18px] border border-maroon/30 bg-surface p-5 shadow-[var(--shadow-card)]"
        >
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="text-lg font-bold text-ink">
              {form.id ? 'تعديل المنتج' : 'إضافة منتج جديد'}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              aria-label="إغلاق النموذج"
              className="touch-target inline-flex h-11 w-11 items-center justify-center rounded-[12px] text-muted hover:bg-surface-warm"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="prod-name" label="اسم المنتج" required>
              <input
                id="prod-name"
                type="text"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="مثال: إسورة لؤلؤ رقيقة"
                className={fieldInputClass(false)}
              />
            </FormField>

            <FormField
              id="prod-slug"
              label="الرابط المختصر (إنجليزي بدون مسافات)"
              required
              helper="مثال: pearl-bracelet-1"
            >
              <input
                id="prod-slug"
                type="text"
                dir="ltr"
                value={form.slug}
                onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))}
                placeholder="pearl-bracelet-1"
                className={`${fieldInputClass(false)} text-start`}
              />
            </FormField>

            <FormField id="prod-category" label="الفئة" required>
              <select
                id="prod-category"
                value={form.category}
                onChange={(e) => {
                  const cat = categories.find((c) => c._id === e.target.value);
                  setForm((p) => ({
                    ...p,
                    category: e.target.value,
                    line: cat?.line ?? p.line,
                  }));
                }}
                className={fieldInputClass(false)}
              >
                <option value="">اختيار الفئة...</option>
                {categories.map((cat) => (
                  <option key={cat._id} value={cat._id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="prod-price" label="السعر الأساسي (ج.م.)" required>
              <input
                id="prod-price"
                type="number"
                min={0}
                value={form.basePrice}
                onChange={(e) => setForm((p) => ({ ...p, basePrice: e.target.value }))}
                className={fieldInputClass(false)}
              />
            </FormField>

            <FormField id="prod-min" label="أقل مدة تنفيذ (أيام)">
              <input
                id="prod-min"
                type="number"
                min={1}
                value={form.leadTimeDaysMin}
                onChange={(e) => setForm((p) => ({ ...p, leadTimeDaysMin: e.target.value }))}
                className={fieldInputClass(false)}
              />
            </FormField>

            <FormField id="prod-max" label="أقصى مدة تنفيذ (أيام)">
              <input
                id="prod-max"
                type="number"
                min={1}
                value={form.leadTimeDaysMax}
                onChange={(e) => setForm((p) => ({ ...p, leadTimeDaysMax: e.target.value }))}
                className={fieldInputClass(false)}
              />
            </FormField>
          </div>

          <FormField id="prod-short" label="وصف قصير">
            <input
              id="prod-short"
              type="text"
              value={form.shortDescription}
              onChange={(e) => setForm((p) => ({ ...p, shortDescription: e.target.value }))}
              placeholder="سطر واحد يظهر في البطاقة"
              className={fieldInputClass(false)}
            />
          </FormField>

          <FormField id="prod-desc" label="الوصف الكامل">
            <textarea
              id="prod-desc"
              rows={3}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              className={fieldInputClass(false)}
            />
          </FormField>

          {/* Cloudinary image upload */}
          <div className="space-y-2">
            <p className="text-sm font-semibold text-ink">صور المنتج</p>
            <div className="flex flex-wrap items-center gap-3">
              {form.images.map((img, idx) => (
                <div key={`${img.publicId}-${idx}`} className="relative h-20 w-20 overflow-hidden rounded-[12px] border border-border">
                  <img src={img.url} alt={img.alt} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    aria-label="حذف الصورة"
                    onClick={() =>
                      setForm((p) => ({ ...p, images: p.images.filter((_, i) => i !== idx) }))
                    }
                    className="absolute end-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-ink/80 text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}

              <input
                id="admin-prod-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageUpload}
                className="sr-only"
              />
              <label
                htmlFor="admin-prod-image"
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[14px] border border-dashed border-maroon bg-surface-blush/50 px-4 text-sm font-bold text-maroon hover:bg-surface-blush"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                <span>{uploading ? 'جار الرفع...' : 'رفع صورة جديدة'}</span>
              </label>
            </div>
          </div>

          <label className="flex min-h-11 cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
              className="h-5 w-5 accent-maroon"
            />
            <span className="text-sm font-semibold text-ink">عرض المنتج في المتجر</span>
          </label>

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={saving || uploading}
              className="inline-flex min-h-12 items-center justify-center rounded-[16px] bg-maroon px-6 text-base font-bold text-white hover:bg-maroon-dark disabled:opacity-60"
            >
              {saving ? 'جار الحفظ...' : 'حفظ المنتج'}
            </button>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="inline-flex min-h-12 items-center justify-center rounded-[16px] border border-border-strong bg-surface px-5 text-sm font-semibold text-ink"
            >
              إلغاء
            </button>
          </div>
        </form>
      )}

      {loading && <p className="text-sm text-muted">جار التحميل...</p>}

      {!loading && categories.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`min-h-11 rounded-[16px] border px-4 text-sm font-semibold transition-colors ${
              categoryFilter === 'all'
                ? 'border-maroon bg-maroon text-white'
                : 'border-border-strong bg-surface text-ink hover:border-maroon'
            }`}
          >
            كل الفئات
          </button>
          {categories.map((cat) => (
            <button
              key={cat._id}
              type="button"
              onClick={() => setCategoryFilter(cat._id)}
              className={`min-h-11 rounded-[16px] border px-4 text-sm font-semibold transition-colors ${
                categoryFilter === cat._id
                  ? 'border-maroon bg-maroon text-white'
                  : 'border-border-strong bg-surface text-ink hover:border-maroon'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      )}

      {!loading && products.length === 0 && (
        <p className="rounded-[18px] border border-border bg-surface p-6 text-sm text-muted">
          لا توجد منتجات مضافة بعد.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {products
          .filter((product) => {
            if (categoryFilter === 'all') return true;
            const catId =
              typeof product.category === 'object' && product.category
                ? product.category._id
                : String(product.category ?? '');
            return catId === categoryFilter;
          })
          .map((product) => (
          <article
            key={product._id}
            className="flex items-center gap-3 rounded-[18px] border border-border bg-surface p-3.5 shadow-[var(--shadow-card)]"
          >
            <img
              src={product.images[0]?.url || '/images/hero-petal.jpg'}
              alt={product.name}
              className="h-20 w-20 shrink-0 rounded-[14px] object-cover"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <h2 className="truncate text-base font-bold text-ink">{product.name}</h2>
              <div className="flex flex-wrap items-center gap-2">
                <Price amount={product.basePrice} className="text-sm text-maroon" />
                <button
                  type="button"
                  onClick={() => void toggleProductActive(product)}
                  className="min-h-8"
                  aria-label={`تبديل نشر ${product.name}`}
                >
                  <StatusPill
                    label={product.active ? 'منشور' : 'مخفي'}
                    tone={product.active ? 'success' : 'neutral'}
                  />
                </button>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => openEdit(product)}
                aria-label={`تعديل ${product.name}`}
                className="touch-target inline-flex h-11 w-11 items-center justify-center rounded-[14px] border border-border-strong bg-surface text-maroon hover:border-maroon hover:bg-surface-blush"
              >
                <Edit3 className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setSuccessMsg(null);
                  setDeleteTarget(product);
                }}
                aria-label={`حذف ${product.name}`}
                className="touch-target inline-flex h-11 w-11 items-center justify-center rounded-[14px] border border-danger/30 bg-danger-bg/60 text-danger hover:bg-danger-bg"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </article>
        ))}
      </div>

      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-product-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md space-y-4 rounded-[20px] border border-border bg-surface p-6 shadow-xl">
            <h2 id="delete-product-title" className="text-lg font-extrabold text-ink">
              هل تريدون حذف «{deleteTarget.name}»؟
            </h2>
            <p className="text-sm leading-relaxed text-muted">
              لن تتأثر أي طلبات مسجلة مسبقا لهذا المنتج؛ سيتم أرشفته مع الإبقاء على بيانات
              الطلبات السابقة إذا طلب من قبل، أو حذفه نهائيا إذا لم يطلب.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex min-h-12 flex-1 items-center justify-center rounded-[16px] bg-danger px-4 text-sm font-bold text-white hover:bg-danger/90 disabled:opacity-60"
              >
                {deleting ? 'جار الحذف...' : 'نعم، حذف المنتج'}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="inline-flex min-h-12 flex-1 items-center justify-center rounded-[16px] border border-border-strong bg-surface px-4 text-sm font-bold text-ink hover:bg-surface-warm"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
