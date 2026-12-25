import { LogOut, Package, Shield, Sparkles, User } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError, apiFetch, type ApiZone } from '../api/client';
import { CopyOrderCode } from '../components/CopyOrderCode';
import { FormField } from '../components/FormField';
import { MyCustomRequests } from '../components/MyCustomRequests';
import { Price } from '../components/Price';
import { StatusPill } from '../components/StatusPill';
import { orderStatusTone } from '../utils/orderStatus';
import { InstapayPayButton } from '../components/InstapayPayButton';
import { WhatsAppContactButton } from '../components/WhatsAppContactButton';
import { clearAuthSession, setCustomerSession, type CustomerUser } from '../store/authSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { fieldInputClass, formatEGP, normalizeEgyptianPhone } from '../utils/format';

type AccountTab = 'profile' | 'orders' | 'custom' | 'password';

interface AccountOrderSummary {
  orderCode: string;
  status: string;
  statusLabel: string;
  zoneName: string;
  total: number;
  depositDue: number;
  depositPaid: number;
  remainder: number;
  items: Array<{ productName: string; quantity: number }>;
  createdAt: string;
}

interface AccountOrderDetail extends AccountOrderSummary {
  timeline: Array<{ status: string; label: string; at: string }>;
}

export function AccountPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { role, customer, initialized } = useAppSelector((state) => state.auth);

  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');
  const activeTab: AccountTab =
    urlTab === 'custom' || urlTab === 'profile' || urlTab === 'password' ? urlTab : 'orders';

  const setTab = (next: AccountTab) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'orders') {
      params.delete('tab');
    } else {
      params.set('tab', next);
    }
    setSearchParams(params, { replace: true });
  };
  const tab = activeTab;

  // Profile form state
  const [zones, setZones] = useState<ApiZone[]>([]);
  const [name, setName] = useState(customer?.name ?? '');
  const [mobile, setMobile] = useState(customer?.mobile ?? '');
  const [defaultZoneId, setDefaultZoneId] = useState(customer?.defaultZoneId ?? '');
  const [defaultAddress, setDefaultAddress] = useState(customer?.defaultAddress ?? '');
  const [mobileConfirmPassword, setMobileConfirmPassword] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  // Orders state
  const [orders, setOrders] = useState<AccountOrderSummary[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersErr, setOrdersErr] = useState<string | null>(null);
  const [trackedOrder, setTrackedOrder] = useState<AccountOrderDetail | null>(null);
  const [trackingCode, setTrackingCode] = useState<string | null>(null);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passSaving, setPassSaving] = useState(false);
  const [passMsg, setPassMsg] = useState<string | null>(null);
  const [passErr, setPassErr] = useState<string | null>(null);

  useEffect(() => {
    if (!initialized) return;
    if (role === 'admin') {
      navigate('/admin/orders', { replace: true });
      return;
    }
    if (role !== 'customer') {
      navigate('/login', { replace: true, state: { from: '/account' } });
    }
  }, [initialized, role, navigate]);

  useEffect(() => {
    if (role !== 'customer') return;
    let active = true;
    Promise.all([
      apiFetch<{ zones: ApiZone[] }>('/api/delivery-zones'),
      apiFetch<{ orders: AccountOrderSummary[] }>('/api/account/orders'),
      apiFetch<{ customer: CustomerUser }>('/api/account/profile'),
    ])
      .then(([zRes, oRes, pRes]) => {
        if (!active) return;
        setZones(zRes.zones);
        setOrders(oRes.orders);
        setName(pRes.customer.name);
        setMobile(pRes.customer.mobile);
        setDefaultZoneId(pRes.customer.defaultZoneId ?? '');
        setDefaultAddress(pRes.customer.defaultAddress ?? '');
        setOrdersErr(null);
      })
      .catch((err) => {
        if (!active) return;
        setOrdersErr(err instanceof ApiError ? err.message : 'تعذر تحميل بيانات حسابك.');
      })
      .finally(() => {
        if (active) setOrdersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [role]);

  const mobileChanged =
    Boolean(customer) && normalizeEgyptianPhone(mobile) !== customer?.mobile;

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setProfileErr(null);
    setProfileSaving(true);
    try {
      const res = await apiFetch<{ customer: CustomerUser; message: string }>(
        '/api/account/profile',
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: name.trim(),
            mobile: mobile.trim(),
            defaultZoneId: defaultZoneId || null,
            defaultAddress: defaultAddress.trim(),
            currentPassword: mobileChanged ? mobileConfirmPassword : undefined,
          }),
        },
      );
      dispatch(setCustomerSession(res.customer));
      setMobileConfirmPassword('');
      setProfileMsg(res.message);
    } catch (err) {
      setProfileErr(err instanceof ApiError ? err.message : 'تعذر حفظ التعديلات.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleTrackOrder = async (orderCode: string) => {
    if (trackedOrder?.orderCode === orderCode) {
      setTrackedOrder(null);
      return;
    }
    setTrackingCode(orderCode);
    setOrdersErr(null);
    try {
      const res = await apiFetch<{ order: AccountOrderDetail }>(
        `/api/account/orders/${encodeURIComponent(orderCode)}`,
      );
      setTrackedOrder(res.order);
    } catch (err) {
      setOrdersErr(err instanceof ApiError ? err.message : 'تعذر عرض تفاصيل التتبع.');
    } finally {
      setTrackingCode(null);
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setPassMsg(null);
    setPassErr(null);
    setPassSaving(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/account/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword: confirmNewPassword,
        }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPassMsg(res.message);
    } catch (err) {
      setPassErr(err instanceof ApiError ? err.message : 'تعذر تغيير كلمة المرور.');
    } finally {
      setPassSaving(false);
    }
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      dispatch(clearAuthSession());
      navigate('/', { replace: true });
    }
  };

  if (!initialized || role !== 'customer' || !customer) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 text-center text-sm text-muted">
        جار تحميل الحساب...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">
            مرحبا، {customer.name}
          </h1>
          <p dir="ltr" className="text-start text-sm text-muted">
            {customer.mobile}
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex min-h-11 items-center gap-2 rounded-[16px] border border-danger/30 bg-danger-bg/60 px-4 text-sm font-bold text-danger hover:bg-danger-bg"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>تسجيل الخروج</span>
        </button>
      </div>

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="أقسام الحساب"
        className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-4 rounded-[18px] border border-border bg-surface p-1.5 shadow-[var(--shadow-card)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'orders'}
          onClick={() => setTab('orders')}
          className={`flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] px-2 text-sm font-bold transition-colors ${
            tab === 'orders' ? 'bg-maroon text-white' : 'text-ink hover:bg-surface-blush'
          }`}
        >
          <Package className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>طلبات المتجر</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'custom'}
          onClick={() => setTab('custom')}
          className={`flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] px-2 text-sm font-bold transition-colors ${
            tab === 'custom' ? 'bg-maroon text-white' : 'text-ink hover:bg-surface-blush'
          }`}
        >
          <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>تصميم خاص</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'profile'}
          onClick={() => setTab('profile')}
          className={`flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] px-2 text-sm font-bold transition-colors ${
            tab === 'profile' ? 'bg-maroon text-white' : 'text-ink hover:bg-surface-blush'
          }`}
        >
          <User className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>بياناتي</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'password'}
          onClick={() => setTab('password')}
          className={`flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] px-2 text-sm font-bold transition-colors ${
            tab === 'password' ? 'bg-maroon text-white' : 'text-ink hover:bg-surface-blush'
          }`}
        >
          <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>كلمة المرور</span>
        </button>
      </div>

      {/* Tab 1: My Orders */}
      {tab === 'orders' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink">
              <Package className="h-5 w-5 text-maroon" aria-hidden="true" />
              طلبات المتجر
            </h2>
            <WhatsAppContactButton message="مرحبا Petal، عندي استفسار بخصوص طلب من المتجر." />
          </div>
          {ordersLoading && (
            <div className="rounded-[18px] border border-border bg-surface p-8 text-center text-sm text-muted">
              جار تحميل الطلبات...
            </div>
          )}
          {ordersErr && (
            <div role="alert" className="rounded-[14px] border border-danger/25 bg-danger-bg p-4 text-sm text-danger">
              {ordersErr}
            </div>
          )}
          {!ordersLoading && !ordersErr && orders.length === 0 && (
            <div className="rounded-[18px] border border-border bg-surface p-8 text-center text-sm text-muted">
              لا توجد طلبات مسجلة على هذا الحساب حتى الآن.
            </div>
          )}
          {orders.map((order) => {
            const expanded = trackedOrder?.orderCode === order.orderCode;
            return (
              <article
                key={order.orderCode}
                className="space-y-3 rounded-[18px] border border-border bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <CopyOrderCode orderCode={order.orderCode} variant="compact" />
                    <p className="text-xs text-muted">
                      {new Date(order.createdAt).toLocaleDateString('ar-EG')} • {order.zoneName}
                    </p>
                  </div>
                  <StatusPill
                    label={order.statusLabel}
                    tone={orderStatusTone(order.status)}
                  />
                </div>

                {(order.status === 'pending_confirmation' ||
                  order.status === 'awaiting_deposit') &&
                  order.depositPaid < order.depositDue && (
                    <div className="space-y-3 rounded-[14px] border border-blush bg-surface-blush/70 p-3">
                      <p className="text-sm font-semibold leading-relaxed text-maroon">
                        بانتظار العربون علشان نبدأ نشتغل على طلبك. ابعت{' '}
                        <Price amount={order.depositDue - order.depositPaid} className="text-maroon" />{' '}
                        على إنستاباي وابعت صورة التحويل على واتساب، وأول ما يوصل هنبدأ التنفيذ على
                        طول.
                      </p>
                      <InstapayPayButton amount={order.depositDue - order.depositPaid} />
                    </div>
                  )}

                <ul className="space-y-1 text-sm text-ink">
                  {order.items.map((item, idx) => (
                    <li key={`${item.productName}-${idx}`}>
                      {item.productName} × {item.quantity.toLocaleString('ar-EG')}
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-sm">
                  <div className="space-y-0.5">
                    <p>
                      <span className="text-muted">الإجمالي: </span>
                      <Price amount={order.total} className="text-ink" />
                    </p>
                    <p className="text-xs text-muted">
                      العربون المدفوع: <Price amount={order.depositPaid} className="text-success" /> •
                      المتبقي: <Price amount={order.remainder} className="text-maroon" />
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <WhatsAppContactButton
                      label="تواصل تأكيد العربون عن طريق الواتساب"
                      message={[
                        'مرحبا Petal، عايز اعمل تأكيد العربون لطلبي.',
                        `رقم الطلب: ${order.orderCode}`,
                        `الاسم: ${customer.name}`,
                        `رقم الموبايل: ${customer.mobile}`,
                        `المنتجات: ${order.items.map((item) => `${item.productName} × ${item.quantity}`).join('، ')}`,
                        `المنطقة: ${order.zoneName}`,
                        `الإجمالي: ${order.total} ج.م.`,
                        `العربون المطلوب: ${order.depositDue} ج.م.`,
                        `العربون المدفوع: ${order.depositPaid} ج.م.`,
                        `المتبقي عند الاستلام: ${order.remainder} ج.م.`,
                        `حالة الطلب: ${order.statusLabel}`,
                      ].join('\n')}
                    />
                    <button
                      type="button"
                      disabled={trackingCode === order.orderCode}
                    onClick={() => void handleTrackOrder(order.orderCode)}
                    className="min-h-11 rounded-[14px] border border-border-strong bg-cream px-4 text-sm font-bold text-maroon hover:border-maroon hover:bg-surface-blush"
                  >
                    {trackingCode === order.orderCode
                      ? 'جار التحميل...'
                      : expanded
                        ? 'إخفاء التتبع'
                          : 'تتبع الحالة'}
                    </button>
                  </div>
                </div>

                {expanded && trackedOrder && (
                  <div className="rounded-[14px] border border-border bg-cream p-3.5 text-sm">
                    <p className="mb-2 font-bold text-ink">سجل حالة الطلب</p>
                    <ol className="space-y-1.5 text-muted">
                      {trackedOrder.timeline.map((step, idx) => (
                        <li key={`${step.status}-${idx}`} className="flex justify-between gap-2">
                          <span className="font-medium text-ink">{step.label}</span>
                          <span className="text-xs">
                            {new Date(step.at).toLocaleDateString('ar-EG')}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}

      {/* Tab: Custom Design Requests */}
      {tab === 'custom' && <MyCustomRequests />}

      {/* Tab 2: My Profile */}
      {tab === 'profile' && (
        <form
          onSubmit={handleProfileSave}
          className="space-y-4 rounded-[18px] border border-border bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
        >
          <FormField id="acc-name" label="الاسم" required>
            <input
              id="acc-name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={fieldInputClass(false)}
            />
          </FormField>

          <FormField
            id="acc-mobile"
            label="رقم الموبايل"
            required
            helper="تغيير رقم الموبايل يتطلب إدخال كلمة المرور الحالية."
          >
            <input
              id="acc-mobile"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              dir="ltr"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              className={`${fieldInputClass(false)} text-start`}
            />
          </FormField>

          {mobileChanged && (
            <FormField id="acc-mobile-pass" label="كلمة المرور الحالية لتأكيد تغيير الرقم" required>
              <input
                id="acc-mobile-pass"
                type="password"
                value={mobileConfirmPassword}
                onChange={(e) => setMobileConfirmPassword(e.target.value)}
                className={fieldInputClass(false)}
              />
            </FormField>
          )}

          <FormField id="acc-zone" label="منطقة التوصيل الافتراضية (المنصورة فقط)">
            <select
              id="acc-zone"
              value={defaultZoneId}
              onChange={(e) => setDefaultZoneId(e.target.value)}
              className={fieldInputClass(false)}
            >
              <option value="">بدون تحديد مسبق</option>
              {zones.map((z) => (
                <option key={z._id} value={z._id}>
                  {z.name} — {formatEGP(z.fee)}
                </option>
              ))}
            </select>
          </FormField>

          <FormField id="acc-address" label="العنوان الافتراضي بالتفصيل">
            <textarea
              id="acc-address"
              rows={3}
              value={defaultAddress}
              onChange={(e) => setDefaultAddress(e.target.value)}
              placeholder="الشارع، رقم العمارة، الدور، الشقة..."
              className={fieldInputClass(false)}
            />
          </FormField>

          {profileMsg && (
            <p role="status" className="rounded-[14px] border border-success/25 bg-success-bg p-3 text-sm font-semibold text-success">
              {profileMsg}
            </p>
          )}
          {profileErr && (
            <p role="alert" className="rounded-[14px] border border-danger/25 bg-danger-bg p-3 text-sm font-semibold text-danger">
              {profileErr}
            </p>
          )}

          <button
            type="submit"
            disabled={profileSaving}
            className="inline-flex min-h-12 items-center justify-center rounded-[16px] bg-maroon px-6 text-base font-bold text-white hover:bg-maroon-dark disabled:opacity-60"
          >
            {profileSaving ? 'جار الحفظ...' : 'حفظ البيانات'}
          </button>
        </form>
      )}

      {/* Tab 3: Change Password */}
      {tab === 'password' && (
        <form
          onSubmit={handlePasswordChange}
          className="space-y-4 rounded-[18px] border border-border bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
        >
          <FormField id="pass-cur" label="كلمة المرور الحالية" required>
            <input
              id="pass-cur"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className={fieldInputClass(false)}
            />
          </FormField>

          <FormField id="pass-new" label="كلمة المرور الجديدة" required helper="٨ أحرف على الأقل">
            <input
              id="pass-new"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className={fieldInputClass(false)}
            />
          </FormField>

          <FormField id="pass-confirm" label="تأكيد كلمة المرور الجديدة" required>
            <input
              id="pass-confirm"
              type="password"
              autoComplete="new-password"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              className={fieldInputClass(false)}
            />
          </FormField>

          {passMsg && (
            <p role="status" className="rounded-[14px] border border-success/25 bg-success-bg p-3 text-sm font-semibold text-success">
              {passMsg}
            </p>
          )}
          {passErr && (
            <p role="alert" className="rounded-[14px] border border-danger/25 bg-danger-bg p-3 text-sm font-semibold text-danger">
              {passErr}
            </p>
          )}

          <button
            type="submit"
            disabled={passSaving}
            className="inline-flex min-h-12 items-center justify-center rounded-[16px] bg-maroon px-6 text-base font-bold text-white hover:bg-maroon-dark disabled:opacity-60"
          >
            {passSaving ? 'جار التحديث...' : 'تغيير كلمة المرور'}
          </button>
        </form>
      )}
    </div>
  );
}
