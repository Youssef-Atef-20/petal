import { STORE_CONFIG } from '../data/seed';

/**
 * Single consistent announcement bar rendered above the header at every breakpoint.
 */
export function AnnouncementBar() {
  return (
    <div
      role="region"
      aria-label="إعلان المتجر"
      className="w-full bg-maroon text-cream"
    >
      <div className="mx-auto flex min-h-12 max-w-7xl items-center justify-center px-3 py-1.5 text-center text-xs font-medium leading-snug sm:min-h-10 sm:px-6 sm:text-sm">
        <p>
          صنع عند الطلب داخل {STORE_CONFIG.city} • عربون ٥٠٪ عبر إنستاباي والباقي عند الاستلام
        </p>
      </div>
    </div>
  );
}
