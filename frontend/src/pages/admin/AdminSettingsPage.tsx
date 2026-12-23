import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiFetch } from '../../api/client';
import { FormField } from '../../components/FormField';
import { fieldInputClass } from '../../utils/format';

interface AdminSettings {
  storeOpen: boolean;
  weeklyCapacity: number;
  giftWrappingFee: number;
  whatsappNumber: string;
  instapayDetails: string;
  facebookUrl: string;
  announcementText: string;
}

export function AdminSettingsPage() {
  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch<{ settings: AdminSettings }>('/api/admin/settings')
      .then((res) => {
        if (!active) return;
        setSettings(res.settings);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'تعذّر تحميل الإعدادات.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch<{ settings: AdminSettings }>('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          storeOpen: settings.storeOpen,
          weeklyCapacity: Number(settings.weeklyCapacity),
          giftWrappingFee: Number(settings.giftWrappingFee),
          whatsappNumber: settings.whatsappNumber.trim(),
          instapayDetails: settings.instapayDetails.trim(),
          facebookUrl: settings.facebookUrl.trim(),
          announcementText: settings.announcementText.trim(),
        }),
      });
      setSettings(res.settings);
      setSuccessMsg('تم حفظ الإعدادات بنجاح.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذّر حفظ الإعدادات.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="text-sm text-muted">جارٍ التحميل...</p>;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">إعدادات المتجر</h1>
        <p className="mt-1 text-sm text-muted">
          حدّثي الطاقة الأسبوعية، رسوم تغليف الهدية، ورقم واتساب وبيانات إنستاباي.
        </p>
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

      {settings && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-[18px] border border-border bg-surface p-5 shadow-[var(--shadow-card)]"
        >
          <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-[16px] border border-border-strong bg-cream px-4 py-3">
            <div>
              <p className="text-sm font-bold text-ink">استقبال الطلبات الجديدة</p>
              <p className="text-xs text-muted">
                {settings.storeOpen ? 'المتجر مفتوح ويستقبل الطلبات' : 'استقبال الطلبات متوقف مؤقتًا'}
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.storeOpen}
              onChange={(e) => setSettings({ ...settings, storeOpen: e.target.checked })}
              className="h-5 w-5 accent-maroon"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="set-cap" label="الحد الأقصى للطلبات أسبوعيًا">
              <input
                id="set-cap"
                type="number"
                min={0}
                value={settings.weeklyCapacity}
                onChange={(e) =>
                  setSettings({ ...settings, weeklyCapacity: Number(e.target.value) || 0 })
                }
                className={fieldInputClass(false)}
              />
            </FormField>

            <FormField id="set-wrap" label="سعر تغليف الهدية (ج.م.)">
              <input
                id="set-wrap"
                type="number"
                min={0}
                value={settings.giftWrappingFee}
                onChange={(e) =>
                  setSettings({ ...settings, giftWrappingFee: Number(e.target.value) || 0 })
                }
                className={fieldInputClass(false)}
              />
            </FormField>

            <FormField
              id="set-wa"
              label="رقم واتساب المتجر (بصيغة دولية مثل 2010...)"
            >
              <input
                id="set-wa"
                type="text"
                dir="ltr"
                value={settings.whatsappNumber}
                onChange={(e) => setSettings({ ...settings, whatsappNumber: e.target.value })}
                placeholder="201000000000"
                className={`${fieldInputClass(false)} text-start`}
              />
            </FormField>

            <FormField id="set-fb" label="رابط صفحة فيسبوك">
              <input
                id="set-fb"
                type="url"
                dir="ltr"
                value={settings.facebookUrl}
                onChange={(e) => setSettings({ ...settings, facebookUrl: e.target.value })}
                placeholder="https://www.facebook.com/..."
                className={`${fieldInputClass(false)} text-start`}
              />
            </FormField>
          </div>

          <FormField id="set-instapay" label="بيانات تحويل إنستاباي">
            <input
              id="set-instapay"
              type="text"
              value={settings.instapayDetails}
              onChange={(e) => setSettings({ ...settings, instapayDetails: e.target.value })}
              placeholder="مثال: عنوان الدفع أو رقم الهاتف المسجل على إنستاباي"
              className={fieldInputClass(false)}
            />
          </FormField>

          <FormField id="set-ann" label="نص الشريط العلوي">
            <input
              id="set-ann"
              type="text"
              value={settings.announcementText}
              onChange={(e) => setSettings({ ...settings, announcementText: e.target.value })}
              className={fieldInputClass(false)}
            />
          </FormField>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-12 items-center justify-center rounded-[16px] bg-maroon px-6 text-base font-bold text-white hover:bg-maroon-dark disabled:opacity-60"
          >
            {saving ? 'جارٍ الحفظ...' : 'حفظ الإعدادات'}
          </button>
        </form>
      )}
    </div>
  );
}
