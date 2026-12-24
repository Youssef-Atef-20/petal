import { Bell, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { apiFetch, type ApiNotification } from '../api/client';

interface NotificationBellProps {
  endpoint: '/api/account/notifications' | '/api/admin/notifications';
  /**
   * جهة فتح القائمة. الافتراضي end مناسب للهيدر، أما جرس الشريط الجانبي
   * في الأدمن قريب من حافة الشاشة فيحتاج start حتى لا تخرج القائمة بره.
   */
  align?: 'start' | 'end';
}

export function NotificationBell({ endpoint, align = 'end' }: NotificationBellProps) {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<ApiNotification[]>([]);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelPos, setPanelPos] = useState<{ top: number; left: number } | null>(null);

  // القائمة بتترسم في آخر الصفحة (portal) لأن الهيدر فيه backdrop-blur،
  // وده بيخلي أي عنصر fixed جواه يتموضع بالنسبة للهيدر مش الشاشة فيتقطع.
  const toggleOpen = () => {
    if (!open && buttonRef.current && window.innerWidth >= 640) {
      const rect = buttonRef.current.getBoundingClientRect();
      const width = 352;
      const left =
        align === 'start' ? rect.left : rect.right - width;
      setPanelPos({
        top: rect.bottom + 8,
        left: Math.min(Math.max(8, left), window.innerWidth - width - 8),
      });
    } else {
      setPanelPos(null);
    }
    setOpen((prev) => !prev);
    void load();
  };

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ notifications: ApiNotification[] }>(endpoint);
      setNotifications(res.notifications);
    } catch {
      // الإشعارات إضافة مساعدة، فشل تحميلها لا يعطل الصفحة.
    }
  }, [endpoint]);

  useEffect(() => {
    const initial = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => void load(), 30000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        !(panelRef.current && panelRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [open]);

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  const openNotification = async (notification: ApiNotification) => {
    const id = notification._id;
    if (!notification.readAt && id) {
      setNotifications((prev) =>
        prev.map((n) =>
          n._id === id ? { ...n, readAt: new Date().toISOString() } : n,
        ),
      );
      try {
        await apiFetch(`${endpoint}/${id}/read`, { method: 'PATCH' });
      } catch {
        // التنقل أهم من تسجيل القراءة، وسيعاد التحميل بعد قليل.
      }
    }
    setOpen(false);
    if (notification.link) navigate(notification.link);
  };

  const markAllRead = async () => {
    setNotifications((prev) =>
      prev.map((n) => (n.readAt ? n : { ...n, readAt: new Date().toISOString() })),
    );
    try {
      await apiFetch(`${endpoint}/read-all`, { method: 'POST' });
    } catch {
      void load();
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={unreadCount > 0 ? `الإشعارات، ${unreadCount} غير مقروء` : 'الإشعارات'}
        aria-expanded={open}
        onClick={toggleOpen}
        className="relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-[14px] border border-border bg-surface text-ink hover:border-maroon hover:text-maroon"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -end-1 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-maroon px-1 text-[11px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount.toLocaleString('ar-EG')}
          </span>
        )}
      </button>

      {open &&
        createPortal(
          <>
          {/* على الموبايل القائمة بتتفتح من تحت بعرض الشاشة كله حتى لا تتقطع،
              وعلى الشاشات الأكبر قائمة منسدلة تحت الجرس كالمعتاد. */}
          <button
            type="button"
            aria-label="إغلاق الإشعارات"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[55] bg-ink/40 sm:hidden"
          />
          <div
            ref={panelRef}
            style={panelPos ?? undefined}
            className="fixed inset-x-0 bottom-0 z-[60] flex max-h-[85svh] flex-col overflow-hidden rounded-t-[22px] border border-border bg-surface pb-[env(safe-area-inset-bottom)] shadow-[var(--shadow-card)] sm:inset-x-auto sm:bottom-auto sm:max-h-none sm:w-[22rem] sm:rounded-[18px] sm:pb-0"
          >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="text-sm font-extrabold text-ink">الإشعارات</p>
            <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="min-h-11 px-2 text-sm font-bold text-maroon hover:underline"
              >
                تعليم الكل كمقروء
              </button>
            )}
            <button
              type="button"
              aria-label="إغلاق الإشعارات"
              onClick={() => setOpen(false)}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[12px] text-muted hover:bg-surface-blush hover:text-maroon sm:hidden"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto sm:max-h-[70svh]">
            {notifications.length === 0 && (
              <p className="px-4 py-8 text-center text-sm text-muted">لا توجد إشعارات حتى الآن.</p>
            )}
            {notifications.map((notification) => {
              const id = notification._id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => void openNotification(notification)}
                  className={`flex w-full items-start gap-2.5 border-b border-border px-4 py-3 text-start last:border-b-0 hover:bg-surface-blush ${
                    notification.readAt ? '' : 'bg-surface-blush/60'
                  }`}
                >
                  {!notification.readAt && (
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-maroon"
                    />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-ink">{notification.title}</span>
                    <span className="mt-0.5 block text-sm leading-relaxed text-muted">
                      {notification.message}
                    </span>
                    <span className="mt-1 block text-xs text-muted">
                      {new Date(notification.createdAt).toLocaleString('ar-EG', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          </div>
          </>,
          document.body,
        )}
    </div>
  );
}
