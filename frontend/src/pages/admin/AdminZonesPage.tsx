import { Edit3, Plus, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiFetch, type ApiZone } from '../../api/client';
import { FormField } from '../../components/FormField';
import { Price } from '../../components/Price';
import { StatusPill } from '../../components/StatusPill';
import { fieldInputClass } from '../../utils/format';

export function AdminZonesPage() {
  const [zones, setZones] = useState<ApiZone[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [fee, setFee] = useState('35');
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadZones = async () => {
    try {
      const res = await apiFetch<{ zones: ApiZone[] }>('/api/admin/delivery-zones');
      setZones(res.zones);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذّر تحميل مناطق التوصيل.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    apiFetch<{ zones: ApiZone[] }>('/api/admin/delivery-zones')
      .then((res) => {
        if (!active) return;
        setZones(res.zones);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'تعذّر تحميل مناطق التوصيل.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const openCreate = () => {
    setEditId(null);
    setName('');
    setFee('35');
    setActive(true);
    setFormOpen(true);
    setSuccessMsg(null);
  };

  const openEdit = (zone: ApiZone) => {
    setEditId(zone._id);
    setName(zone.name);
    setFee(String(zone.fee));
    setActive(Boolean(zone.active));
    setFormOpen(true);
    setSuccessMsg(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const numFee = Number(fee);
    if (!name.trim() || Number.isNaN(numFee) || numFee < 0) {
      setError('أدخلي اسم المنطقة ورسوم التوصيل بشكل صحيح.');
      return;
    }

    setSaving(true);
    try {
      if (editId) {
        await apiFetch(`/api/admin/delivery-zones/${editId}`, {
          method: 'PATCH',
          body: JSON.stringify({ name: name.trim(), fee: numFee, active }),
        });
        setSuccessMsg('تم تحديث منطقة التوصيل.');
      } else {
        await apiFetch('/api/admin/delivery-zones', {
          method: 'POST',
          body: JSON.stringify({ name: name.trim(), fee: numFee, active }),
        });
        setSuccessMsg('تم إضافة منطقة التوصيل.');
      }
      setFormOpen(false);
      await loadZones();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذّر حفظ المنطقة.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (zone: ApiZone) => {
    setError(null);
    try {
      await apiFetch(`/api/admin/delivery-zones/${zone._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !zone.active }),
      });
      await loadZones();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذّر تحديث حالة المنطقة.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">مناطق التوصيل (المنصورة)</h1>
          <p className="mt-1 text-sm text-muted">التوصيل للمنزل داخل المنصورة فقط.</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-[16px] bg-maroon px-4 text-sm font-bold text-white hover:bg-maroon-dark"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>إضافة منطقة</span>
        </button>
      </div>

      {successMsg && (
        <div role="status" className="rounded-[14px] border border-success/25 bg-success-bg p-3 text-sm font-semibold text-success">
          {successMsg}
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-[14px] border border-danger/25 bg-danger-bg p-4 text-sm text-danger">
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
              {editId ? 'تعديل منطقة التوصيل' : 'إضافة منطقة جديدة'}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              aria-label="إغلاق"
              className="touch-target inline-flex h-11 w-11 items-center justify-center rounded-[12px] text-muted"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="zone-name" label="اسم المنطقة أو الحي" required>
              <input
                id="zone-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: حي الجامعة"
                className={fieldInputClass(false)}
              />
            </FormField>

            <FormField id="zone-fee" label="رسوم التوصيل (ج.م.)" required>
              <input
                id="zone-fee"
                type="number"
                min={0}
                value={fee}
                onChange={(e) => setFee(e.target.value)}
                className={fieldInputClass(false)}
              />
            </FormField>
          </div>

          <label className="flex min-h-11 cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="h-5 w-5 accent-maroon"
            />
            <span className="text-sm font-semibold text-ink">تفعيل التوصيل لهذه المنطقة</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-12 items-center justify-center rounded-[16px] bg-maroon px-6 text-base font-bold text-white disabled:opacity-60"
          >
            {saving ? 'جارٍ الحفظ...' : 'حفظ المنطقة'}
          </button>
        </form>
      )}

      {loading && <p className="text-sm text-muted">جارٍ التحميل...</p>}

      <div className="space-y-3">
        {zones.map((zone) => (
          <div
            key={zone._id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-border bg-surface p-4 shadow-[var(--shadow-card)]"
          >
            <div>
              <h2 className="text-base font-bold text-ink">{zone.name}</h2>
              <p className="text-sm text-muted">
                رسوم التوصيل: <Price amount={zone.fee} className="text-maroon" />
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void toggleActive(zone)}
                className="min-h-11"
                aria-label={`تبديل تفعيل ${zone.name}`}
              >
                <StatusPill
                  label={zone.active ? 'مفعّلة' : 'موقوفة'}
                  tone={zone.active ? 'success' : 'neutral'}
                />
              </button>
              <button
                type="button"
                onClick={() => openEdit(zone)}
                aria-label={`تعديل ${zone.name}`}
                className="touch-target inline-flex h-11 w-11 items-center justify-center rounded-[14px] border border-border-strong bg-surface text-maroon hover:border-maroon hover:bg-surface-blush"
              >
                <Edit3 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
