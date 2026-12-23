import { Lock } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError, apiFetch } from '../../api/client';
import { FormField } from '../../components/FormField';
import { fieldInputClass } from '../../utils/format';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError('أدخلي اسم المستخدم وكلمة المرور.');
      return;
    }

    setLoading(true);
    try {
      await apiFetch('/api/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });
      navigate('/admin/orders', { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'تعذّر تسجيل الدخول الآن، تأكدي من اتصال الخادم.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-svh w-full items-center justify-center bg-cream px-4 py-10">
      <div className="w-full max-w-md space-y-6 rounded-[20px] border border-border bg-surface p-6 shadow-[var(--shadow-card)] sm:p-8">
        <div className="space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-surface-blush text-maroon">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="brand-wordmark text-3xl font-semibold text-maroon">Petal</p>
          <h1 className="text-xl font-extrabold text-ink">دخول لوحة الإدارة</h1>
          <p className="text-sm text-muted">هذه الصفحة مخصصة لمشغّلة المتجر فقط.</p>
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
            {loading ? 'جارٍ الدخول...' : 'تسجيل الدخول'}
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
