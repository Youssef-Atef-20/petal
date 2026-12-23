import { Edit3, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiFetch, type ApiCategory } from '../../api/client';
import { FormField } from '../../components/FormField';
import { StatusPill } from '../../components/StatusPill';
import { fieldInputClass, toArabicIndic } from '../../utils/format';

interface CategoryFormState {
  id?: string;
  name: string;
  slug: string;
  line: 'accessory' | 'mug';
  description: string;
  active: boolean;
  sortOrder: string;
}

const EMPTY_FORM: CategoryFormState = {
  name: '',
  slug: '',
  line: 'accessory',
  description: '',
  active: true,
  sortOrder: '0',
};

export function AdminCategoriesPage() {
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<CategoryFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ApiCategory | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadCategories = async () => {
    try {
      const res = await apiFetch<{ categories: ApiCategory[] }>('/api/admin/categories');
      setCategories(res.categories);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر تحميل الفئات.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    apiFetch<{ categories: ApiCategory[] }>('/api/admin/categories')
      .then((res) => {
        if (!active) return;
        setCategories(res.categories);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'تعذر تحميل الفئات.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setFormOpen(true);
    setSuccessMsg(null);
    setError(null);
  };

  const openEdit = (cat: ApiCategory) => {
    setForm({
      id: cat._id,
      name: cat.name,
      slug: cat.slug,
      line: cat.line,
      description: cat.description ?? '',
      active: cat.active ?? true,
      sortOrder: String(cat.sortOrder ?? 0),
    });
    setFormOpen(true);
    setSuccessMsg(null);
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const trimmedName = form.name.trim();
    if (trimmedName.length < 2) {
      setError('يرجى كتابة اسم الفئة (حرفين على الأقل).');
      return;
    }

    const trimmedSlug = form.slug.trim().toLowerCase();
    if (trimmedSlug && !/^[a-z0-9-]+$/.test(trimmedSlug)) {
      setError('الرابط المختصر يجب أن يحتوي على حروف إنجليزية صغيرة وأرقام وشرطة فقط.');
      return;
    }

    setSaving(true);
    const payload = {
      name: trimmedName,
      slug: trimmedSlug || undefined,
      line: form.line,
      description: form.description.trim(),
      active: form.active,
      sortOrder: Math.max(0, Number(form.sortOrder) || 0),
    };

    try {
      if (form.id) {
        await apiFetch(`/api/admin/categories/${form.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setSuccessMsg('تم تحديث الفئة بنجاح.');
      } else {
        await apiFetch('/api/admin/categories', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setSuccessMsg('تم إضافة الفئة بنجاح.');
      }
      setFormOpen(false);
      await loadCategories();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر حفظ الفئة.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (cat: ApiCategory) => {
    setError(null);
    setSuccessMsg(null);
    try {
      await apiFetch(`/api/admin/categories/${cat._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !(cat.active ?? true) }),
      });
      await loadCategories();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر تغيير حالة الفئة.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(
        `/api/admin/categories/${deleteTarget._id}`,
        { method: 'DELETE' },
      );
      setCategories((prev) => prev.filter((c) => c._id !== deleteTarget._id));
      setSuccessMsg(res.message || `تم حذف الفئة «${deleteTarget.name}» بنجاح.`);
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر حذف الفئة.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">الفئات</h1>
          <p className="mt-1 text-sm text-muted">
            إضافة وتعديل فئات المنتجات والتحكم في ظهورها بالمتجر.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-[16px] bg-maroon px-4 text-sm font-bold text-white hover:bg-maroon-dark"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>إضافة فئة جديدة</span>
        </button>
      </div>

      {successMsg && (
        <div
          role="status"
          className="rounded-[14px] border border-success/25 bg-success-bg p-3 text-sm font-semibold text-success"
        >
          {successMsg}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-[14px] border border-danger/25 bg-danger-bg p-3 text-sm font-semibold text-danger"
        >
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
              {form.id ? 'تعديل الفئة' : 'إضافة فئة جديدة'}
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
            <FormField id="cat-name" label="اسم الفئة" required>
              <input
                id="cat-name"
                type="text"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="مثال: بروشات يدوية"
                className={fieldInputClass(false)}
              />
            </FormField>

            <FormField
              id="cat-slug"
              label="الرابط المختصر (اختياري)"
              helper="يترك فارغا للتوليد التلقائي، أو يكتب بحروف إنجليزية صغيرة وشرطة"
            >
              <input
                id="cat-slug"
                type="text"
                dir="ltr"
                value={form.slug}
                onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))}
                placeholder="handmade-brooches"
                className={`${fieldInputClass(false)} text-start`}
              />
            </FormField>

            <FormField id="cat-line" label="الخط الرئيسي" required>
              <select
                id="cat-line"
                value={form.line}
                onChange={(e) =>
                  setForm((p) => ({ ...p, line: e.target.value as 'accessory' | 'mug' }))
                }
                className={fieldInputClass(false)}
              >
                <option value="accessory">اكسسوارات يدوية</option>
                <option value="mug">مجات استراس</option>
              </select>
            </FormField>

            <FormField id="cat-order" label="ترتيب العرض">
              <input
                id="cat-order"
                type="number"
                min={0}
                value={form.sortOrder}
                onChange={(e) => setForm((p) => ({ ...p, sortOrder: e.target.value }))}
                className={fieldInputClass(false)}
              />
            </FormField>
          </div>

          <FormField id="cat-desc" label="وصف الفئة (اختياري)">
            <textarea
              id="cat-desc"
              rows={2}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="وصف مختصر يظهر في صفحة الفئة"
              className={fieldInputClass(false)}
            />
          </FormField>

          <label className="flex min-h-11 cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
              className="h-5 w-5 accent-maroon"
            />
            <span className="text-sm font-semibold text-ink">تفعيل الفئة في المتجر</span>
          </label>

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-12 items-center justify-center rounded-[16px] bg-maroon px-6 text-base font-bold text-white hover:bg-maroon-dark disabled:opacity-60"
            >
              {saving ? 'جار الحفظ...' : 'حفظ الفئة'}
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

      {!loading && categories.length === 0 && (
        <p className="rounded-[18px] border border-border bg-surface p-6 text-sm text-muted">
          لا توجد فئات مضافة بعد.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {categories.map((cat) => {
          const isActive = cat.active ?? true;
          const count = cat.productCount ?? 0;
          return (
            <article
              key={cat._id}
              className="flex items-start justify-between gap-3 rounded-[18px] border border-border bg-surface p-4 shadow-[var(--shadow-card)]"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-ink">{cat.name}</h2>
                  <button
                    type="button"
                    onClick={() => void toggleActive(cat)}
                    className="min-h-8"
                    aria-label={`تبديل تفعيل ${cat.name}`}
                  >
                    <StatusPill
                      label={isActive ? 'مفعلة' : 'معطلة'}
                      tone={isActive ? 'success' : 'neutral'}
                    />
                  </button>
                </div>
                {cat.description && (
                  <p className="line-clamp-2 text-xs text-muted">{cat.description}</p>
                )}
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                  <span>عدد المنتجات: {toArabicIndic(count)}</span>
                  <span dir="ltr" className="font-mono text-[11px]">
                    /{cat.slug}
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEdit(cat)}
                  aria-label={`تعديل ${cat.name}`}
                  className="touch-target inline-flex h-11 w-11 items-center justify-center rounded-[14px] border border-border-strong bg-surface text-maroon hover:border-maroon hover:bg-surface-blush"
                >
                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSuccessMsg(null);
                    setDeleteTarget(cat);
                  }}
                  aria-label={`حذف ${cat.name}`}
                  className="touch-target inline-flex h-11 w-11 items-center justify-center rounded-[14px] border border-danger/30 bg-danger-bg/60 text-danger hover:bg-danger-bg"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-category-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md space-y-4 rounded-[20px] border border-border bg-surface p-6 shadow-xl">
            <h2 id="delete-category-title" className="text-lg font-extrabold text-ink">
              هل تريدون حذف الفئة «{deleteTarget.name}»؟
            </h2>
            {(deleteTarget.productCount ?? 0) > 0 ? (
              <p className="rounded-[12px] border border-warning/30 bg-warning-bg p-3 text-sm font-medium text-warning">
                تحتوي هذه الفئة حاليا على {toArabicIndic(deleteTarget.productCount ?? 0)} منتج.
                يرجى نقل المنتجات إلى فئة أخرى أو حذفها أولا، أو تعطيل الفئة مؤقتا بدلا من حذفها.
              </p>
            ) : (
              <p className="text-sm leading-relaxed text-muted">
                هذه الفئة فارغة ولا تحتوي على منتجات، وسيتم حذفها نهائيا.
              </p>
            )}
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                disabled={deleting || (deleteTarget.productCount ?? 0) > 0}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex min-h-12 flex-1 items-center justify-center rounded-[16px] bg-danger px-4 text-sm font-bold text-white hover:bg-danger/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {deleting ? 'جار الحذف...' : 'نعم، حذف الفئة'}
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
