import { Grid2X2, Home, PackageSearch, ShoppingBag, Sparkles } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { selectCartCount } from '../store/cartSlice';
import { useAppSelector } from '../store/hooks';
import { toArabicIndic } from '../utils/format';

/**
 * Fixed full-width mobile bottom action bar.
 * Visible on mobile/small screens; every tap target is >= 44px high.
 */
export function MobileBottomBar() {
  const cartCount = useAppSelector(selectCartCount);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold transition-colors ${
      isActive ? 'text-maroon' : 'text-muted hover:text-ink'
    }`;

  return (
    <nav
      aria-label="شريط التنقل السفلي"
      className="fixed inset-x-0 bottom-0 z-40 w-full border-t border-border bg-surface/95 shadow-[var(--shadow-nav)] backdrop-blur-sm md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="flex w-full items-stretch justify-around">
        <NavLink to="/" end className={linkClass}>
          <Home className="h-5 w-5" aria-hidden="true" />
          <span>الرئيسية</span>
        </NavLink>
        <NavLink to="/shop" className={linkClass}>
          <Grid2X2 className="h-5 w-5" aria-hidden="true" />
          <span>المتجر</span>
        </NavLink>
        <NavLink to="/custom-design" className={linkClass}>
          <Sparkles className="h-5 w-5" aria-hidden="true" />
          <span>تصميم خاص</span>
        </NavLink>
        <NavLink to="/track" className={linkClass}>
          <PackageSearch className="h-5 w-5" aria-hidden="true" />
          <span>تتبع</span>
        </NavLink>
        <NavLink to="/cart" className={linkClass}>
          <span className="relative">
            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            {cartCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute -end-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-maroon px-1 text-[10px] font-bold leading-none text-white"
              >
                {toArabicIndic(cartCount)}
              </span>
            )}
          </span>
          <span>السلة</span>
        </NavLink>
      </div>
    </nav>
  );
}
