import { Gift, ShoppingBag, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, type ApiPublicSettings } from '../api/client';
import { OrderSummary } from '../components/OrderSummary';
import { Price } from '../components/Price';
import { QuantitySelector } from '../components/QuantitySelector';
import { STORE_CONFIG } from '../data/seed';
import {
  dismissCartNotice,
  MAX_GIFT_MESSAGE_LENGTH,
  removeItem,
  selectCartSubtotal,
  setGiftMessage,
  setGiftWrapping,
  updateQuantity,
} from '../store/cartSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { optimizeImageUrl, toArabicIndic } from '../utils/format';

export function CartPage() {
  const dispatch = useAppDispatch();
  const { items, giftWrapping, giftMessage, migratedNotice } = useAppSelector((state) => state.cart);
  const { role, initialized } = useAppSelector((state) => state.auth);
  const subtotal = useAppSelector(selectCartSubtotal);
  const [giftWrappingFee, setGiftWrappingFee] = useState(STORE_CONFIG.giftWrappingFee);

  useEffect(() => {
    let active = true;
    apiFetch<{ settings: ApiPublicSettings }>('/api/settings')
      .then((res) => {
        if (!active) return;
        setGiftWrappingFee(res.settings.giftWrappingFee);
      })
      .catch(() => {
        // Keep default display value if settings fetch fails
      });
    return () => {
      active = false;
    };
  }, []);

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center sm:px-6">
        {migratedNotice && (
          <div
            role="status"
            className="mb-6 flex items-center justify-between gap-3 rounded-[16px] border border-warning/30 bg-warning-bg p-4 text-start text-sm font-medium text-warning"
          >
            <span>{migratedNotice}</span>
            <button
              type="button"
              onClick={() => dispatch(dismissCartNotice())}
              aria-label="إغلاق التنبيه"
              className="touch-target inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-surface-blush text-maroon">
          <ShoppingBag className="h-7 w-7" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-extrabold text-ink">السلة فارغة الآن</h1>
        <p className="mt-2 text-base text-muted">
          تصفح الإكسسوارات اليدوية والمجات المزينة بالاستراس واختيار المناسب للهدية.
        </p>
        <Link
          to="/shop"
          className="mt-6 inline-flex min-h-12 items-center justify-center rounded-[16px] bg-maroon px-6 text-base font-bold text-white hover:bg-maroon-dark"
        >
          تصفح المتجر
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <h1 className="mb-6 text-3xl font-extrabold text-ink">سلة الطلب</h1>

      {migratedNotice && (
        <div
          role="status"
          className="mb-5 flex items-center justify-between gap-3 rounded-[16px] border border-warning/30 bg-warning-bg p-4 text-sm font-medium text-warning"
        >
          <span>{migratedNotice}</span>
          <button
            type="button"
            onClick={() => dispatch(dismissCartNotice())}
            aria-label="إغلاق التنبيه"
            className="touch-target inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Items + Gift wrapping */}
        <div className="space-y-4 lg:col-span-7">
          {items.map((item) => (
            <article
              key={item.cartKey}
              className="flex flex-col gap-4 rounded-[18px] border border-border bg-surface p-4 shadow-[var(--shadow-card)] sm:flex-row"
            >
              <Link
                to={`/product/${item.slug}`}
                className="h-24 w-24 shrink-0 overflow-hidden rounded-[14px] bg-surface-warm"
              >
                <img
                  src={optimizeImageUrl(item.image, 200)}
                  alt={item.name}
                  width={96}
                  height={96}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              </Link>

              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      to={`/product/${item.slug}`}
                      className="text-base font-bold text-ink hover:text-maroon"
                    >
                      {item.name}
                    </Link>
                    {item.selectedOptions.length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-sm text-muted">
                        {item.selectedOptions.map((opt) => (
                          <li key={`${opt.groupId}-${opt.choiceId ?? opt.valueLabel}`}>
                            {opt.groupName}: <span className="text-ink">{opt.valueLabel}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => dispatch(removeItem(item.cartKey))}
                    aria-label={`حذف ${item.name} من السلة`}
                    className="touch-target inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] text-muted transition-colors hover:bg-danger-bg hover:text-danger"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-2">
                  <QuantitySelector
                    value={item.quantity}
                    onChange={(next) => dispatch(updateQuantity({ cartKey: item.cartKey, quantity: next }))}
                    itemName={item.name}
                  />
                  <Price amount={item.unitPrice * item.quantity} className="text-lg text-maroon" />
                </div>
              </div>
            </article>
          ))}

          {/* Gift wrapping add-on + free gift message */}
          <section className="rounded-[18px] border border-border bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
            <div className="flex items-start gap-3">
              <img
                src="/images/gift-wrapping.webp"
                width={64}
                height={64}
                loading="lazy"
                decoding="async"
                alt="نموذج تغليف هدية Petal مع شريط عنابي وبطاقة إهداء"
                className="h-16 w-16 shrink-0 rounded-[14px] object-cover"
              />
              <div className="flex-1">
                <h2 className="flex items-center gap-1.5 text-base font-bold text-ink">
                  <Gift className="h-4 w-4 text-maroon" aria-hidden="true" />
                  <span>تغليف هدية ورسالة إهداء</span>
                </h2>
                <p className="mt-0.5 text-sm text-muted">
                  تغليف أنيق بسعر إضافي (<Price amount={giftWrappingFee} className="text-maroon" />)،
                  وبطاقة الإهداء والرسالة <strong>مجانية تماما</strong>.
                </p>
              </div>
            </div>

            <label className="mt-4 flex min-h-12 cursor-pointer items-center gap-3 rounded-[16px] border border-border-strong bg-cream px-4 py-2.5">
              <input
                type="checkbox"
                checked={giftWrapping}
                onChange={(e) => dispatch(setGiftWrapping(e.target.checked))}
                className="h-5 w-5 accent-maroon"
              />
              <span className="flex-1 text-sm font-semibold text-ink sm:text-base">
                إضافة تغليف هدية
              </span>
              <Price amount={giftWrappingFee} className="text-sm text-maroon" />
            </label>

            <div className="mt-4 space-y-1.5">
              <label htmlFor="gift-message" className="block text-sm font-semibold text-ink">
                رسالة بطاقة الإهداء (مجانية — اختياري)
              </label>
              <textarea
                id="gift-message"
                rows={3}
                maxLength={MAX_GIFT_MESSAGE_LENGTH}
                value={giftMessage}
                onChange={(e) => dispatch(setGiftMessage(e.target.value))}
                placeholder="كتابة الرسالة المطلوبة على البطاقة..."
                className="w-full rounded-[16px] border border-border-strong bg-surface px-4 py-2.5 text-base text-ink placeholder:text-muted/80"
              />
              <p className="text-end text-xs text-muted">
                {toArabicIndic(giftMessage.length)} / {toArabicIndic(MAX_GIFT_MESSAGE_LENGTH)}
              </p>
            </div>
          </section>
        </div>

        {/* Summary + CTA */}
        <div className="space-y-4 lg:col-span-5">
          <div className="lg:sticky lg:top-24">
            <OrderSummary
              subtotal={subtotal}
              giftWrappingSelected={giftWrapping}
              giftWrappingFee={giftWrappingFee}
              deliveryFee={0}
              productionWindow={items[0]?.productionWindow ?? STORE_CONFIG.defaultProductionWindow}
            />
            {initialized && role !== 'customer' && (
              <p className="mt-3 rounded-[14px] border border-blush bg-surface-blush/70 p-3 text-xs font-medium leading-relaxed text-maroon">
                إتمام الطلب يتطلب إنشاء حساب أو تسجيل الدخول لمتابعة طلبك وإشعاراته، وستظل السلة محفوظة.
              </p>
            )}
            <Link
              to={
                role === 'customer'
                  ? '/checkout'
                  : '/login?tab=signup&next=/checkout&reason=auth_required'
              }
              className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-[16px] bg-maroon px-6 text-base font-bold text-white transition-colors hover:bg-maroon-dark"
            >
              المتابعة لإتمام الطلب
            </Link>
            <Link
              to="/shop"
              className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-[16px] border border-border-strong bg-surface px-6 text-sm font-semibold text-ink hover:border-maroon"
            >
              إضافة منتجات أخرى
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
