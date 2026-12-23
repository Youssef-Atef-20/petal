import { Link } from 'react-router-dom';
import { STORE_CONFIG } from '../data/seed';

export function Footer() {
  return (
    <footer className="mt-12 w-full border-t border-border bg-surface-warm/70 pb-20 md:pb-8">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-3 lg:px-8">
        <div className="space-y-2.5">
          <p className="brand-wordmark text-3xl font-semibold text-maroon">Petal</p>
          <p className="text-sm leading-relaxed text-muted">
            اكسسوارات يدوية ومجات مزينة بالاستراس، مصنوعة عند الطلب بحب داخل مدينة المنصورة.
          </p>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-bold text-ink">روابط سريعة</h2>
          <ul className="space-y-1 text-sm">
            <li>
              <Link to="/shop" className="inline-flex min-h-9 items-center text-muted hover:text-maroon">
                تصفح المنتجات
              </Link>
            </li>
            <li>
              <Link to="/custom-design" className="inline-flex min-h-9 items-center text-muted hover:text-maroon">
                طلب تصميم خاص
              </Link>
            </li>
            <li>
              <Link to="/track" className="inline-flex min-h-9 items-center text-muted hover:text-maroon">
                تتبع طلبك
              </Link>
            </li>
            <li>
              <Link to="/policies" className="inline-flex min-h-9 items-center text-muted hover:text-maroon">
                السياسات والشروط
              </Link>
            </li>
          </ul>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-bold text-ink">التواصل والنطاق</h2>
          <p className="text-sm text-muted">التوصيل المنزلي داخل {STORE_CONFIG.city}.</p>
          <div className="flex flex-wrap gap-2 pt-1">
            <a
              href={`https://wa.me/${STORE_CONFIG.whatsappNumber}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center rounded-[16px] border border-border-strong bg-surface px-4 text-sm font-semibold text-ink hover:border-maroon hover:text-maroon"
            >
              واتساب
            </a>
            <a
              href={STORE_CONFIG.facebookUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center rounded-[16px] border border-border-strong bg-surface px-4 text-sm font-semibold text-ink hover:border-maroon hover:text-maroon"
            >
              فيسبوك
            </a>
            <Link
              to="/admin/orders"
              className="inline-flex min-h-11 items-center rounded-[16px] border border-border bg-surface-blush px-4 text-sm font-semibold text-maroon hover:border-maroon"
            >
              لوحة الإدارة
            </Link>
          </div>
        </div>
      </div>

      <div className="border-t border-border px-4 py-4 text-center text-xs text-muted sm:px-6">
        <p>{STORE_CONFIG.seedNotice}</p>
        <p className="mt-1">© ٢٠٢٦ Petal — جميع الحقوق محفوظة.</p>
      </div>
    </footer>
  );
}
