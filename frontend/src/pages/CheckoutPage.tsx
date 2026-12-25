import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  ApiError,
  apiFetch,
  generateIdempotencyKey,
  type ApiPublicSettings,
  type ApiZone,
} from '../api/client';
import { FormField } from '../components/FormField';
import { OrderSummary } from '../components/OrderSummary';
import { STORE_CONFIG } from '../data/seed';
import { clearAuthSession } from '../store/authSlice';
import { clearCart, selectCartSubtotal } from '../store/cartSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { fieldInputClass, formatEGP, isValidEgyptianMobile } from '../utils/format';

const CHECKOUT_DRAFT_KEY = 'petal_checkout_draft';

interface CheckoutDraft {
  name: string;
  phone: string;
  zoneId: string;
  address: string;
  notes: string;
  acceptedPolicy: boolean;
}

function readCheckoutDraft(): CheckoutDraft | null {
  try {
    const raw = window.sessionStorage.getItem(CHECKOUT_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as CheckoutDraft) : null;
  } catch {
    return null;
  }
}

interface CheckoutErrors {
  name?: string;
  phone?: string;
  zoneId?: string;
  address?: string;
  acceptedPolicy?: string;
}

interface OrderCreateResponse {
  reused: boolean;
  order: {
    orderCode: string;
    status: string;
    statusLabel: string;
    zoneName: string;
    subtotal: number;
    giftWrapFee: number;
    deliveryFee: number;
    total: number;
    depositDue: number;
    remainder: number;
    instapayDetails: string;
  };
  whatsappUrl: string;
}

export function CheckoutPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { items, giftWrapping, giftMessage } = useAppSelector((state) => state.cart);
  const { role, customer, initialized } = useAppSelector((state) => state.auth);
  const subtotal = useAppSelector(selectCartSubtotal);

  const [initialDraft] = useState<CheckoutDraft | null>(() => readCheckoutDraft());
  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey());
  const [zones, setZones] = useState<ApiZone[]>([]);
  const [settings, setSettings] = useState<ApiPublicSettings | null>(null);
  const [loadingInit, setLoadingInit] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);

  const [name, setName] = useState(() => initialDraft?.name || customer?.name || '');
  const [phone, setPhone] = useState(() => initialDraft?.phone || customer?.mobile || '');
  const [zoneId, setZoneId] = useState(
    () => initialDraft?.zoneId || customer?.defaultZoneId || '',
  );
  const [address, setAddress] = useState(
    () => initialDraft?.address || customer?.defaultAddress || '',
  );
  const [notes, setNotes] = useState(() => initialDraft?.notes || '');
  const [acceptedPolicy, setAcceptedPolicy] = useState(
    () => initialDraft?.acceptedPolicy ?? false,
  );
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!initialized || role !== 'customer') return;
    let active = true;
    Promise.all([
      apiFetch<{ zones: ApiZone[] }>('/api/delivery-zones'),
      apiFetch<{ settings: ApiPublicSettings }>('/api/settings'),
    ])
      .then(([zRes, sRes]) => {
        if (!active) return;
        setZones(zRes.zones);
        setZoneId((prev) => {
          if (prev && zRes.zones.some((z) => z._id === prev)) return prev;
          if (customer?.defaultZoneId && zRes.zones.some((z) => z._id === customer.defaultZoneId)) {
            return customer.defaultZoneId;
          }
          return zRes.zones[0]?._id ?? '';
        });
        if (customer) {
          setName((prev) => prev || customer.name);
          setPhone((prev) => prev || customer.mobile);
          if (customer.defaultAddress) {
            setAddress((prev) => prev || customer.defaultAddress);
          }
        }
        setSettings(sRes.settings);
        setInitError(null);
      })
      .catch((err) => {
        if (!active) return;
        setInitError(
          err instanceof ApiError
            ? err.message
            : 'تعذر تحميل مناطق التوصيل وإعدادات المتجر. حاول تحديث الصفحة.',
        );
      })
      .finally(() => {
        if (active) setLoadingInit(false);
      });
    return () => {
      active = false;
    };
  }, [initialized, role, customer]);

  if (!initialized) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center text-base font-semibold text-muted">
        جار التحقق من الجلسة...
      </div>
    );
  }

  if (role !== 'customer') {
    return <Navigate to="/login?tab=signup&next=/checkout&reason=auth_required" replace />;
  }

  const selectedZone = zones.find((z) => z._id === zoneId);
  const giftWrappingFee = settings?.giftWrappingFee ?? STORE_CONFIG.giftWrappingFee;
  const storeOpen = settings?.storeOpen ?? true;

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center sm:px-6">
        <h1 className="text-2xl font-extrabold text-ink">لا توجد منتجات لإتمام الطلب</h1>
        <p className="mt-2 text-base text-muted">يرجى إضافة منتج واحد على الأقل إلى السلة أولا.</p>
        <Link
          to="/shop"
          className="mt-5 inline-flex min-h-12 items-center justify-center rounded-[16px] bg-maroon px-6 text-base font-bold text-white"
        >
          تصفح المتجر
        </Link>
      </div>
    );
  }

  const validate = (): CheckoutErrors => {
    const next: CheckoutErrors = {};
    if (name.trim().length < 2) next.name = 'يرجى كتابة الاسم بالكامل.';
    if (!isValidEgyptianMobile(phone)) {
      next.phone = 'يرجى إدخال رقم موبايل مصري صحيح (مثال: 01012345678).';
    }
    if (!selectedZone) next.zoneId = 'يرجى اختيار منطقة التوصيل داخل المنصورة.';
    if (address.trim().length < 8) {
      next.address = 'يرجى كتابة العنوان بالتفصيل (الشارع، رقم العمارة، الدور أو الشقة).';
    }
    if (!acceptedPolicy) {
      next.acceptedPolicy = 'يجب الموافقة على سياسات العربون والإلغاء والعيوب قبل إرسال الطلب.';
    }
    return next;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const validation = validate();
    setErrors(validation);
    if (Object.keys(validation).length > 0 || !selectedZone) return;

    setSubmitting(true);
    try {
      const response = await apiFetch<OrderCreateResponse>('/api/orders', {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKeyRef.current,
        },
        body: JSON.stringify({
          customerName: name.trim(),
          mobile: phone.trim(),
          zoneId: selectedZone._id,
          address: address.trim(),
          notes: notes.trim() || undefined,
          giftWrapping,
          giftMessage: giftMessage.trim() || undefined,
          acceptedPolicy: true,
          items: items.map((item) => {
            const selectedChoices: Record<string, string> = {};
            const textInputs: Record<string, string> = {};
            for (const opt of item.selectedOptions) {
              if (opt.type === 'select' && opt.choiceId) {
                selectedChoices[opt.groupId] = opt.choiceId;
              } else if (opt.type === 'text' && opt.valueLabel) {
                textInputs[opt.groupId] = opt.valueLabel;
              }
            }
            return {
              productId: item.productId,
              quantity: item.quantity,
              selectedChoices,
              textInputs,
            };
          }),
        }),
      });

      try {
        window.sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
        window.sessionStorage.setItem(
          'petal_last_order',
          JSON.stringify({
            ...response.order,
            whatsappUrl: response.whatsappUrl,
          }),
        );
      } catch {
        // Ignore session storage errors
      }

      dispatch(clearCart());
      navigate(`/order-confirmation/${response.order.orderCode}`);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.code === 'AUTH_REQUIRED')) {
        try {
          window.sessionStorage.setItem(
            CHECKOUT_DRAFT_KEY,
            JSON.stringify({
              name,
              phone,
              zoneId,
              address,
              notes,
              acceptedPolicy,
            }),
          );
        } catch {
          // Ignore session storage errors
        }
        dispatch(clearAuthSession());
        navigate('/login?tab=login&next=/checkout&reason=session_expired', { replace: true });
        return;
      }
      setSubmitError(
        err instanceof ApiError
          ? err.message
          : 'تعذر إرسال الطلب الآن. البيانات ما زالت محفوظة، حاول مرة أخرى.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mb-6 space-y-1">
        <h1 className="text-3xl font-extrabold text-ink">إتمام الطلب</h1>
        <p className="text-sm text-muted sm:text-base">
          توصيل منزلي داخل {STORE_CONFIG.city} • مرتبط بحسابك لمتابعة الحالة والإشعارات.
        </p>
      </div>

      {!storeOpen && (
        <div
          role="alert"
          className="mb-5 rounded-[16px] border border-warning/30 bg-warning-bg p-4 text-sm font-medium text-warning"
        >
          استقبال الطلبات الجديدة متوقف مؤقتا الآن. يمكن التواصل عبر واتساب للاستفسار.
        </div>
      )}

      {initError && (
        <div
          role="alert"
          className="mb-5 rounded-[16px] border border-danger/25 bg-danger-bg p-4 text-sm font-medium text-danger"
        >
          {initError}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="space-y-4 rounded-[18px] border border-border bg-surface p-4 shadow-[var(--shadow-card)] sm:p-6">
            <h2 className="text-lg font-bold text-ink">بيانات التواصل والتوصيل</h2>

            <FormField id="checkout-name" label="الاسم" required error={errors.name}>
              <input
                id="checkout-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                }}
                aria-invalid={Boolean(errors.name)}
                placeholder="مثال: مريم أحمد"
                className={fieldInputClass(Boolean(errors.name))}
              />
            </FormField>

            <FormField
              id="checkout-phone"
              label="رقم الموبايل (يفضل عليه واتساب)"
              required
              helper="يستخدم لتأكيد الطلب وتتبع حالته لاحقا."
              error={errors.phone}
            >
              <input
                id="checkout-phone"
                type="tel"
                dir="ltr"
                autoComplete="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
                }}
                aria-invalid={Boolean(errors.phone)}
                placeholder="رقم الموبايل"
                className={`${fieldInputClass(Boolean(errors.phone))} text-start`}
              />
            </FormField>

            <FormField
              id="checkout-zone"
              label="منطقة التوصيل (المنصورة فقط)"
              required
              error={errors.zoneId}
            >
              <select
                id="checkout-zone"
                disabled={loadingInit || zones.length === 0}
                value={zoneId}
                onChange={(e) => {
                  setZoneId(e.target.value);
                  if (errors.zoneId) setErrors((prev) => ({ ...prev, zoneId: undefined }));
                }}
                aria-invalid={Boolean(errors.zoneId)}
                className={fieldInputClass(Boolean(errors.zoneId))}
              >
                <option value="">
                  {loadingInit ? 'جار تحميل المناطق...' : 'اختيار المنطقة...'}
                </option>
                {zones.map((zone) => (
                  <option key={zone._id} value={zone._id}>
                    {zone.name} — {formatEGP(zone.fee)}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="checkout-address" label="العنوان بالتفصيل" required error={errors.address}>
              <textarea
                id="checkout-address"
                rows={3}
                autoComplete="street-address"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  if (errors.address) setErrors((prev) => ({ ...prev, address: undefined }));
                }}
                aria-invalid={Boolean(errors.address)}
                placeholder="اسم الشارع، رقم العمارة، الدور، الشقة، وأقرب علامة مميزة"
                className={fieldInputClass(Boolean(errors.address))}
              />
            </FormField>

            <FormField id="checkout-notes" label="ملاحظات للتوصيل أو الطلب (اختياري)">
              <input
                id="checkout-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="مثال: يفضل الاتصال قبل التوصيل بنصف ساعة"
                className={fieldInputClass(false)}
              />
            </FormField>
          </div>

          <div className="rounded-[18px] border border-border bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
            <label className="flex min-h-12 cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={acceptedPolicy}
                onChange={(e) => {
                  setAcceptedPolicy(e.target.checked);
                  if (errors.acceptedPolicy) {
                    setErrors((prev) => ({ ...prev, acceptedPolicy: undefined }));
                  }
                }}
                aria-invalid={Boolean(errors.acceptedPolicy)}
                className="mt-1 h-5 w-5 shrink-0 accent-maroon"
              />
              <span className="text-sm leading-relaxed text-ink">
                الموافقة على{' '}
                <Link to="/policies" className="font-bold text-maroon underline">
                  سياسات الطلب
                </Link>
                : الصنع عند الطلب، عربون ٥٠٪ عبر إنستاباي قبل التنفيذ، استرداد العربون كاملا قبل
                بدء التنفيذ فقط، وعدم الاسترجاع إلا عند عيب أو كسر أو منتج خاطئ.
              </span>
            </label>
            {errors.acceptedPolicy && (
              <p role="alert" className="mt-2 text-sm font-medium text-danger">
                {errors.acceptedPolicy}
              </p>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="space-y-4 lg:sticky lg:top-24">
            <OrderSummary
              subtotal={subtotal}
              giftWrappingSelected={giftWrapping}
              giftWrappingFee={giftWrappingFee}
              deliveryFee={selectedZone?.fee ?? 0}
              deliveryZoneName={selectedZone?.name}
              productionWindow={items[0]?.productionWindow ?? STORE_CONFIG.defaultProductionWindow}
            />

            {submitError && (
              <p
                role="alert"
                className="rounded-[14px] border border-danger/25 bg-danger-bg px-4 py-3 text-sm font-medium text-danger"
              >
                {submitError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || !storeOpen || loadingInit || Boolean(initError)}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-[16px] bg-maroon px-6 text-base font-bold text-white transition-colors hover:bg-maroon-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? 'جار حفظ الطلب...' : 'تأكيد الطلب ومتابعة واتساب'}
            </button>

            <p className="text-center text-xs leading-relaxed text-muted">
              تعاد جميع الأسعار والرسوم والعربون وحساب الطاقة الإنتاجية داخل الخادم لضمان الدقة.
            </p>
          </div>
        </div>
      </form>
    </div>
  );
}
