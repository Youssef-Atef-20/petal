import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError, apiFetch, setCsrfToken } from '../../api/client';
import { FormField } from '../../components/FormField';
import { PetalLogo } from '../../components/PetalLogo';
import { fieldInputClass } from '../../utils/format';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let active = true;
    apiFetch<{ admin: { username: string }; csrfToken?: string }>('/api/admin/auth/me')
      .then((res) => {
        if (!active) return;
        if (res.csrfToken) setCsrfToken(res.csrfToken);
        navigate('/admin/orders', { replace: true });
      })
      .catch(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError('يرجى إدخال اسم المستخدم وكلمة المرور.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<{ csrfToken?: string }>('/api/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });
      if (res.csrfToken) setCsrfToken(res.csrfToken);
      navigate('/admin/orders', { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'تعذر تسجيل الدخول الآن، يرجى التأكد من اتصال الخادم.',
      );
    } finally {
      setLoading(false);
    }
  };

  if (checkingSession) {
    return (
      <div className="flex min-h-svh w-full items-center justify-center bg-cream text-base font-semibold text-muted">
        جار التحقق من الجلسة...
      </div>
    );
  }

  return (
    <div className="flex min-h-svh w-full items-center justify-center bg-cream px-4 py-10">
      <div className="w-full max-w-md space-y-6 rounded-[20px] border border-border bg-surface p-6 shadow-[var(--shadow-card)] sm:p-8">
        <div className="space-y-2 text-center">
          <PetalLogo className="mx-auto h-11 w-11" />
          <p className="brand-wordmark text-3xl font-semibold text-maroon">Petal</p>
          <h1 className="text-xl font-extrabold text-ink">دخول لوحة الإدارة</h1>
          <p className="text-sm text-muted">هذه الصفحة مخصصة لإدارة المتجر فقط.</p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <FormField id="admin-username" label="اسم المستخدم" required>
            <input
              id="admin-username"
              type="text"
              autoComplete="username"
              dir="ltr"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="اسم المستخدم"
              className={`${fieldInputClass(false)} text-start`}
            />
          </FormField>

          <FormField id="admin-password" label="كلمة المرور" required>
            <input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••"
              className={fieldInputClass(false)}
            />
          </FormField>

          {error && (
            <p
              role="alert"
              className="rounded-[14px] border border-danger/25 bg-danger-bg px-4 py-3 text-sm font-medium text-danger"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-[16px] bg-maroon px-6 text-base font-bold text-white hover:bg-maroon-dark disabled:opacity-60"
          >
            {loading ? 'جار الدخول...' : 'تسجيل الدخول'}
          </button>
        </form>

        <div className="text-center">
          <Link to="/" className="text-sm font-semibold text-muted hover:text-maroon">
            العودة إلى المتجر
          </Link>
        </div>
      </div>
    </div>
  );
}
