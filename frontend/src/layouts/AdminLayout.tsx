import {
  ClipboardList,
  ExternalLink,
  LogOut,
  MapPin,
  Package,
  Settings,
  Sparkles,
  Tags,
} from 'lucide-react';
import { useEffect } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { NotificationBell } from '../components/NotificationBell';
import { clearAuthSession } from '../store/authSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';

const ADMIN_LINKS = [
  { to: '/admin/orders', label: 'الطلبات', icon: ClipboardList },
  { to: '/admin/custom-requests', label: 'تصميم خاص', icon: Sparkles },
  { to: '/admin/products', label: 'المنتجات', icon: Package },
  { to: '/admin/categories', label: 'الفئات', icon: Tags },
  { to: '/admin/delivery-zones', label: 'التوصيل', icon: MapPin },
  { to: '/admin/settings', label: 'الإعدادات', icon: Settings },
];

export function AdminLayout() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { role, admin, initialized } = useAppSelector((state) => state.auth);

  useEffect(() => {
    if (initialized && role !== 'admin') {
      navigate('/login', { replace: true });
    }
  }, [initialized, role, navigate]);

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      dispatch(clearAuthSession());
      navigate('/login', { replace: true });
    }
  };

  return (
    <div className="flex min-h-svh w-full flex-col bg-cream text-ink lg:flex-row">
      {/* Desktop RTL Sidebar */}
      <aside
        aria-label="قائمة لوحة الإدارة"
        className="hidden w-64 shrink-0 flex-col border-e border-border bg-surface lg:sticky lg:top-0 lg:flex lg:h-svh"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-5">
          <div>
            <p className="brand-wordmark text-2xl font-semibold text-maroon">Petal</p>
            <p className="text-xs font-semibold text-muted">
              {admin ? 'مرحبا بك في لوحة التحكم' : 'لوحة الإدارة'}
            </p>
          </div>
          {role === 'admin' && (
            <NotificationBell endpoint="/api/admin/notifications" align="start" />
          )}
        </div>

        <nav className="flex-1 space-y-1.5 overflow-y-auto p-3">
          {ADMIN_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex min-h-12 items-center gap-3 rounded-[16px] px-4 text-base font-semibold transition-colors ${
                    isActive
                      ? 'bg-maroon text-white'
                      : 'text-ink hover:bg-surface-blush hover:text-maroon'
                  }`
                }
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-border p-3">
          <Link
            to="/"
            className="flex min-h-11 items-center justify-between rounded-[16px] border border-border-strong px-4 text-sm font-semibold text-ink hover:border-maroon hover:bg-surface-warm"
          >
            <span>العودة للمتجر</span>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex min-h-11 w-full items-center justify-between rounded-[16px] border border-danger/30 bg-danger-bg/60 px-4 text-sm font-semibold text-danger hover:bg-danger-bg"
          >
            <span>تسجيل الخروج</span>
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </aside>

      {/* Mobile / Tablet Admin Top Bar */}
      <header className="sticky top-0 z-30 flex h-14 w-full items-center justify-between border-b border-border bg-surface/95 px-4 backdrop-blur-sm lg:hidden">
        <div className="flex items-center gap-2">
          <span className="brand-wordmark text-xl font-semibold text-maroon">Petal</span>
          <span className="text-sm font-bold text-ink">لوحة الإدارة</span>
        </div>
        <div className="flex items-center gap-1">
          {role === 'admin' && (
            <NotificationBell endpoint="/api/admin/notifications" />
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="touch-target inline-flex min-h-11 items-center gap-1 rounded-[16px] px-3 text-sm font-semibold text-danger hover:bg-danger-bg"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>خروج</span>
          </button>
        </div>
      </header>

      <main className="min-w-0 flex-1 px-4 py-5 pb-24 sm:px-6 lg:px-8 lg:py-8 lg:pb-10">
        <div className="mx-auto w-full min-w-0 max-w-5xl">
          {!initialized ? (
            <div aria-label="جار التحميل" className="space-y-4">
              <div className="h-9 w-48 animate-pulse rounded-[12px] bg-surface-warm" />
              <div className="h-28 animate-pulse rounded-[18px] bg-surface-warm" />
              <div className="h-28 animate-pulse rounded-[18px] bg-surface-warm" />
              <div className="h-28 animate-pulse rounded-[18px] bg-surface-warm" />
            </div>
          ) : role === 'admin' ? (
            <Outlet />
          ) : null}
        </div>
      </main>

      {/* Mobile / Tablet Admin Bottom Navigation */}
      <nav
        aria-label="تنقل لوحة الإدارة"
        className="fixed inset-x-0 bottom-0 z-40 w-full border-t border-border bg-surface/95 shadow-[var(--shadow-nav)] backdrop-blur-sm lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex w-full items-stretch justify-around">
          {ADMIN_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold transition-colors ${
                    isActive ? 'text-maroon' : 'text-muted hover:text-ink'
                  }`
                }
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}