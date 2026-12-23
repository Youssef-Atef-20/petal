import { Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { selectCartCount } from '../store/cartSlice';
import { useAppSelector } from '../store/hooks';
import { toArabicIndic } from '../utils/format';
import { PetalLogo } from './PetalLogo';

const NAV_LINKS = [
  { to: '/', label: 'الرئيسية', end: true },
  { to: '/shop', label: 'المتجر' },
  { to: '/custom-design', label: 'تصميم خاص' },
  { to: '/track', label: 'تتبع الطلب' },
  { to: '/policies', label: 'السياسات' },
];

/**
 * Single consistent sticky header used across mobile, tablet, and desktop
 * (fixes the Figma defect where tablet header differed from mobile/desktop).
 */
export function Header() {
  const navigate = useNavigate();
  const cartCount = useAppSelector(selectCartCount);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setSearchOpen(false);
    navigate(q ? `/shop?q=${encodeURIComponent(q)}` : '/shop');
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-cream/95 shadow-[var(--shadow-header)] backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6 lg:px-8">
        {/* Right side (RTL start): menu button on mobile/tablet + brand */}
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              setMenuOpen((prev) => !prev);
              setSearchOpen(false);
            }}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={menuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
            className="touch-target inline-flex h-11 w-11 items-center justify-center rounded-[16px] text-ink transition-colors hover:bg-surface-blush lg:hidden"
          >
            {menuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>

          <Link
            to="/"
            onClick={() => setMenuOpen(false)}
            className="touch-target inline-flex items-center gap-2 px-1 text-2xl font-semibold text-maroon sm:text-3xl"
            aria-label="Petal — الصفحة الرئيسية"
          >
            <PetalLogo className="h-7 w-7 shrink-0 sm:h-8 sm:w-8" />
            <span className="brand-wordmark">Petal</span>
          </Link>
        </div>

        {/* Center navigation on desktop */}
        <nav aria-label="التنقل الرئيسي" className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                `inline-flex min-h-11 items-center rounded-[16px] px-3.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-surface-blush text-maroon'
                    : 'text-ink hover:bg-surface-warm hover:text-maroon'
                }`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        {/* Left side (RTL end): Search, Cart, and Admin Login icons */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setSearchOpen((prev) => !prev);
              setMenuOpen(false);
            }}
            aria-expanded={searchOpen}
            aria-controls="header-search-panel"
            aria-label={searchOpen ? 'إغلاق البحث' : 'البحث عن منتج'}
            className="touch-target inline-flex h-11 w-11 items-center justify-center rounded-[16px] text-ink transition-colors hover:bg-surface-blush"
          >
            <Search className="h-5 w-5" aria-hidden="true" />
          </button>

          <Link
            to="/cart"
            aria-label={`السلة (${toArabicIndic(cartCount)} منتجات)`}
            className="touch-target relative inline-flex h-11 w-11 items-center justify-center rounded-[16px] text-ink transition-colors hover:bg-surface-blush"
          >
            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            {cartCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute end-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-maroon px-1 text-xs font-bold leading-none text-white"
              >
                {toArabicIndic(cartCount)}
              </span>
            )}
          </Link>

          <Link
            to="/admin/login"
            aria-label="تسجيل الدخول"
            className="touch-target inline-flex h-11 w-11 items-center justify-center rounded-[16px] text-ink transition-colors hover:bg-surface-blush"
          >
            <User className="h-5 w-5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Expandable Search Panel */}
      {searchOpen && (
        <div
          id="header-search-panel"
          className="border-t border-border bg-surface px-3 py-3 sm:px-6"
        >
          <form
            onSubmit={handleSearchSubmit}
            className="mx-auto flex max-w-2xl items-center gap-2"
            role="search"
          >
            <label htmlFor="header-search-input" className="sr-only">
              ابحثي في منتجات Petal
            </label>
            <input
              id="header-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحثي عن إسورة، عقد، مشبك، أو مج..."
              className="min-h-11 flex-1 rounded-[16px] border border-border-strong bg-cream px-4 text-base text-ink placeholder:text-muted/80"
              autoFocus
            />
            <button
              type="submit"
              className="touch-target inline-flex h-11 items-center justify-center rounded-[16px] bg-maroon px-5 text-sm font-bold text-white transition-colors hover:bg-maroon-dark"
            >
              بحث
            </button>
          </form>
        </div>
      )}

      {/* Mobile / Tablet Navigation Drawer */}
      {menuOpen && (
        <nav
          id="mobile-nav-drawer"
          aria-label="قائمة التنقل"
          className="border-t border-border bg-surface px-3 py-3 shadow-md sm:px-6 lg:hidden"
        >
          <ul className="mx-auto flex max-w-7xl flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <li key={link.to}>
                <NavLink
                  to={link.to}
                  end={link.end}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex min-h-12 items-center rounded-[16px] px-4 text-base font-semibold transition-colors ${
                      isActive
                        ? 'bg-surface-blush text-maroon'
                        : 'text-ink hover:bg-surface-warm'
                    }`
                  }
                >
                  {link.label}
                </NavLink>
              </li>
            ))}
            <li className="mt-1 border-t border-border pt-2">
              <Link
                to="/admin/orders"
                onClick={() => setMenuOpen(false)}
                className="flex min-h-11 items-center rounded-[16px] px-4 text-sm font-medium text-muted hover:bg-surface-warm hover:text-maroon"
              >
                لوحة الإدارة (نسخة تجريبية)
              </Link>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
