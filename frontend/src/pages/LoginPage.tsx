import { Eye, EyeOff } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError, apiFetch, setCsrfToken } from '../api/client';
import { FormField } from '../components/FormField';
import { PetalLogo } from '../components/PetalLogo';
import {
  setAdminSession,
  setCustomerSession,
  type AdminSessionUser,
  type CustomerUser,
} from '../store/authSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { fieldInputClass, isValidEgyptianMobile } from '../utils/format';

type AuthTab = 'login' | 'signup';

const SAFE_REDIRECT_EXACT = new Set([
  '/',
  '/shop',
  '/cart',
  '/checkout',
  '/custom-design',
  '/account',
  '/track',
  '/policies',
]);

function resolveSafeRedirect(raw: string | null | undefined, fallback = '/'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback;
  }
  const pathOnly = trimmed.split('?')[0]?.split('#')[0] ?? '';
  if (SAFE_REDIRECT_EXACT.has(pathOnly) || pathOnly.startsWith('/product/')) {
    return trimmed;
  }
  return fallback;
}

interface AuthApiResponse {
  role: 'admin' | 'customer';
  user: CustomerUser | AdminSessionUser;
  csrfToken?: string;
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const dispatch = useAppDispatch();
  const { role, initialized } = useAppSelector((state) => state.auth);

  const locationState = location.state as {
    from?: string;
    tab?: AuthTab;
    reason?: string;
  } | null;

  const fromPath = resolveSafeRedirect(
    searchParams.get('next') ?? locationState?.from,
    '/',
  );
  const authReason = searchParams.get('reason') ?? locationState?.reason ?? '';
  const initialTab: AuthTab =
    searchParams.get('tab') === 'signup' || locationState?.tab === 'signup'
      ? 'signup'
      : 'login';

  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [showSignupPass, setShowSignupPass] = useState(false);

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginErrors, setLoginErrors] = useState<{ identifier?: string; password?: string }>({});

  // Signup fields
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [signupErrors, setSignupErrors] = useState<{
    name?: string;
    mobile?: string;
    password?: string;
    confirmPassword?: string;
  }>({});

  const [submitError, setSubmitError] = useState<{
    code?: string;
    message: string;
    retryable?: boolean;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const loginPasswordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!initialized) return;
    if (role === 'admin') {
      navigate('/admin/orders', { replace: true });
    } else if (role === 'customer') {
      navigate(fromPath, { replace: true });
    }
  }, [initialized, role, navigate, fromPath]);

  const submitLogin = async () => {
    setSubmitError(null);
    const next: { identifier?: string; password?: string } = {};
    if (identifier.trim().length < 2) {
      next.identifier = 'يرجى إدخال رقم الموبايل أو اسم المستخدم.';
    }
    if (loginPassword.length < 6) {
      next.password = 'كلمة المرور يجب أن تكون ٦ أحرف على الأقل.';
    }
    setLoginErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      const res = await apiFetch<AuthApiResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: identifier.trim(),
          password: loginPassword,
        }),
      });
      if (res.csrfToken) setCsrfToken(res.csrfToken);

      if (res.role === 'admin') {
        dispatch(setAdminSession(res.user as AdminSessionUser));
        navigate('/admin/orders', { replace: true });
      } else {
        dispatch(setCustomerSession(res.user as CustomerUser));
        navigate(fromPath, { replace: true });
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
          setLoginErrors({
            identifier: err.fieldErrors.identifier,
            password: err.fieldErrors.password,
          });
          return;
        }
        if (err.status === 429 || err.code === 'LOGIN_RATE_LIMITED') {
          setSubmitError({
            code: err.code,
            message: 'محاولات دخول كثيرة خلال وقت قصير. يرجى الانتظار عدة دقائق ثم المحاولة مرة أخرى.',
          });
          return;
        }
        if (err.code === 'NETWORK_ERROR' || err.status >= 500) {
          setSubmitError({
            code: err.code,
            message: 'تعذر إتمام تسجيل الدخول بسبب مشكلة في الاتصال أو الخادم. بياناتك ما زالت محفوظة.',
            retryable: true,
          });
          return;
        }
        setSubmitError({ code: err.code, message: err.message });
        return;
      }
      setSubmitError({
        code: 'NETWORK_ERROR',
        message: 'تعذر الاتصال بالخادم. بياناتك ما زالت محفوظة، يرجى المحاولة مرة أخرى.',
        retryable: true,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitLogin();
  };

  const submitSignup = async () => {
    setSubmitError(null);
    const next: {
      name?: string;
      mobile?: string;
      password?: string;
      confirmPassword?: string;
    } = {};

    if (name.trim().length < 2) {
      next.name = 'يرجى كتابة الاسم بالكامل (حرفين على الأقل).';
    }
    if (!isValidEgyptianMobile(mobile)) {
      next.mobile =
        'رقم الموبايل غير صحيح. يجب أن يبدأ بـ 010 أو 011 أو 012 أو 015 ويتكون من ١١ رقما (مثال: 01012345678).';
    }
    if (signupPassword.length < 8) {
      next.password = 'كلمة المرور قصيرة جدا. يجب أن تكون ٨ أحرف على الأقل.';
    }
    if (confirmPassword !== signupPassword) {
      next.confirmPassword = 'كلمتا المرور غير متطابقتين. يرجى التأكد من تطابقهما.';
    }
    setSignupErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      const res = await apiFetch<AuthApiResponse>('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          mobile: mobile.trim(),
          password: signupPassword,
          confirmPassword,
        }),
      });
      if (res.csrfToken) setCsrfToken(res.csrfToken);
      dispatch(setCustomerSession(res.user as CustomerUser));
      navigate(fromPath, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
          setSignupErrors({
            name: err.fieldErrors.name,
            mobile: err.fieldErrors.mobile,
            password: err.fieldErrors.password,
            confirmPassword: err.fieldErrors.confirmPassword,
          });
          return;
        }
        if (err.code === 'ACCOUNT_ALREADY_EXISTS' || err.status === 409) {
          setSubmitError({
            code: 'ACCOUNT_ALREADY_EXISTS',
            message: err.message,
          });
          return;
        }
        if (err.status === 429 || err.code === 'SIGNUP_RATE_LIMITED') {
          setSubmitError({
            code: err.code,
            message: 'محاولات إنشاء حساب كثيرة خلال وقت قصير. يرجى الانتظار عدة دقائق ثم المحاولة مرة أخرى.',
          });
          return;
        }
        if (err.code === 'NETWORK_ERROR' || err.status >= 500) {
          setSubmitError({
            code: err.code,
            message: 'لم يتم إنشاء الحساب بسبب مشكلة في الاتصال أو الخادم. جميع بياناتك ما زالت محفوظة.',
            retryable: true,
          });
          return;
        }
        setSubmitError({ code: err.code, message: err.message });
        return;
      }
      setSubmitError({
        code: 'NETWORK_ERROR',
        message: 'لم يتم إنشاء الحساب لتعذر الاتصال بالخادم. جميع بياناتك ما زالت محفوظة.',
        retryable: true,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignupSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitSignup();
  };

  const switchToLoginWithMobile = () => {
    setIdentifier(mobile.trim());
    setLoginErrors({});
    setSubmitError(null);
    setTab('login');
    window.requestAnimationFrame(() => loginPasswordInputRef.current?.focus());
  };

  if (!initialized) {
    return (
      <div className="flex min-h-[60svh] w-full items-center justify-center text-base font-semibold text-muted">
        جار التحقق من الجلسة...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-8 sm:py-12">
      <div className="space-y-6 rounded-[20px] border border-border bg-surface p-5 shadow-[var(--shadow-card)] sm:p-8">
        <div className="space-y-2 text-center">
          <PetalLogo className="mx-auto h-11 w-11" />
          <p className="brand-wordmark text-3xl font-semibold text-maroon">Petal</p>
          <h1 className="text-xl font-extrabold text-ink">
            {tab === 'login' ? 'تسجيل الدخول' : 'إنشاء حساب جديد'}
          </h1>
          <p className="text-sm text-muted">
            سجل الدخول أو أنشئ حسابا لإتمام الطلبات ومتابعتها بسهولة من حسابك.
          </p>
        </div>

        {authReason === 'session_expired' && (
          <div
            role="status"
            className="rounded-[14px] border border-warning/30 bg-warning-bg p-3.5 text-sm font-medium text-warning"
          >
            انتهت جلسة الدخول الخاصة بك. يرجى تسجيل الدخول مرة أخرى لإرسال الطلب، وبياناتك محفوظة كما هي.
          </div>
        )}

        {authReason === 'auth_required' && (
          <div
            role="status"
            className="rounded-[14px] border border-blush bg-surface-blush/70 p-3.5 text-sm font-medium text-maroon"
          >
            يلزم إنشاء حساب أو تسجيل الدخول لإتمام الطلب ومتابعة حالته وإشعاراته من حسابك.
          </div>
        )}

        {/* Two tabs */}
        <div
          role="tablist"
          aria-label="خيارات الدخول والتسجيل"
          className="grid grid-cols-2 gap-2 rounded-[16px] bg-cream p-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'login'}
            onClick={() => {
              setTab('login');
              setSubmitError(null);
            }}
            className={`min-h-11 rounded-[12px] text-sm font-bold transition-colors ${tab === 'login' ? 'bg-maroon text-white' : 'text-ink hover:bg-surface-blush'
              }`}
          >
            تسجيل الدخول
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'signup'}
            onClick={() => {
              setTab('signup');
              setSubmitError(null);
            }}
            className={`min-h-11 rounded-[12px] text-sm font-bold transition-colors ${tab === 'signup' ? 'bg-maroon text-white' : 'text-ink hover:bg-surface-blush'
              }`}
          >
            إنشاء حساب
          </button>
        </div>

        {tab === 'login' ? (
          <form onSubmit={handleLoginSubmit} noValidate className="space-y-4">
            <FormField
              id="auth-identifier"
              label="رقم الموبايل أو اسم المستخدم"
              required
              error={loginErrors.identifier}
            >
              <input
                id="auth-identifier"
                type="text"
                autoComplete="username"
                dir="ltr"
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  if (loginErrors.identifier) {
                    setLoginErrors((p) => ({ ...p, identifier: undefined }));
                  }
                }}
                placeholder="010... أو اسم المستخدم"
                className={`${fieldInputClass(Boolean(loginErrors.identifier))} text-start`}
              />
            </FormField>

            <FormField id="auth-login-pass" label="كلمة المرور" required error={loginErrors.password}>
              <div className="relative">
                <input
                  ref={loginPasswordInputRef}
                  id="auth-login-pass"
                  type={showLoginPass ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => {
                    setLoginPassword(e.target.value);
                    if (loginErrors.password) {
                      setLoginErrors((p) => ({ ...p, password: undefined }));
                    }
                  }}
                  placeholder="••••••••"
                  className={`${fieldInputClass(Boolean(loginErrors.password))} pe-12`}
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPass((v) => !v)}
                  aria-label={showLoginPass ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  className="touch-target absolute end-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-[12px] text-muted hover:text-maroon"
                >
                  {showLoginPass ? (
                    <EyeOff className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </FormField>

            {submitError && (
              <div
                role="alert"
                className="space-y-2.5 rounded-[14px] border border-danger/25 bg-danger-bg px-4 py-3 text-sm font-medium text-danger"
              >
                <p>{submitError.message}</p>
                {submitError.retryable && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void submitLogin()}
                    className="inline-flex min-h-11 items-center justify-center rounded-[12px] border border-danger/40 bg-surface px-4 text-sm font-bold text-danger hover:bg-danger-bg disabled:opacity-60"
                  >
                    إعادة المحاولة
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-[16px] bg-maroon px-6 text-base font-bold text-white hover:bg-maroon-dark disabled:opacity-60"
            >
              {submitting ? 'جار تسجيل الدخول...' : 'تسجيل الدخول'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSignupSubmit} noValidate className="space-y-4">
            <FormField id="auth-name" label="الاسم" required error={signupErrors.name}>
              <input
                id="auth-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (signupErrors.name) setSignupErrors((p) => ({ ...p, name: undefined }));
                }}
                placeholder="مثال: سارة أحمد"
                className={fieldInputClass(Boolean(signupErrors.name))}
              />
            </FormField>

            <FormField
              id="auth-mobile"
              label="رقم الموبايل"
              required
              error={signupErrors.mobile}
            >
              <input
                id="auth-mobile"
                type="tel"
                inputMode="tel"
                dir="ltr"
                autoComplete="tel"
                value={mobile}
                onChange={(e) => {
                  setMobile(e.target.value);
                  if (signupErrors.mobile) setSignupErrors((p) => ({ ...p, mobile: undefined }));
                }}
                placeholder="01012345678"
                className={`${fieldInputClass(Boolean(signupErrors.mobile))} text-start`}
              />
            </FormField>

            <FormField
              id="auth-signup-pass"
              label="كلمة المرور"
              required
              helper="٨ أحرف على الأقل"
              error={signupErrors.password}
            >
              <div className="relative">
                <input
                  id="auth-signup-pass"
                  type={showSignupPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={signupPassword}
                  onChange={(e) => {
                    setSignupPassword(e.target.value);
                    if (signupErrors.password) {
                      setSignupErrors((p) => ({ ...p, password: undefined }));
                    }
                  }}
                  placeholder="••••••••"
                  className={`${fieldInputClass(Boolean(signupErrors.password))} pe-12`}
                />
                <button
                  type="button"
                  onClick={() => setShowSignupPass((v) => !v)}
                  aria-label={showSignupPass ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  className="touch-target absolute end-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-[12px] text-muted hover:text-maroon"
                >
                  {showSignupPass ? (
                    <EyeOff className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </FormField>

            <FormField
              id="auth-signup-confirm"
              label="تأكيد كلمة المرور"
              required
              error={signupErrors.confirmPassword}
            >
              <input
                id="auth-signup-confirm"
                type={showSignupPass ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (signupErrors.confirmPassword) {
                    setSignupErrors((p) => ({ ...p, confirmPassword: undefined }));
                  }
                }}
                placeholder="••••••••"
                className={fieldInputClass(Boolean(signupErrors.confirmPassword))}
              />
            </FormField>

            {submitError && (
              <div
                role="alert"
                className="space-y-3 rounded-[14px] border border-danger/25 bg-danger-bg px-4 py-3 text-sm font-medium text-danger"
              >
                <p>{submitError.message}</p>
                {submitError.code === 'ACCOUNT_ALREADY_EXISTS' && (
                  <button
                    type="button"
                    onClick={switchToLoginWithMobile}
                    className="inline-flex min-h-11 items-center justify-center rounded-[12px] bg-maroon px-5 text-sm font-bold text-white hover:bg-maroon-dark"
                  >
                    تسجيل الدخول
                  </button>
                )}
                {submitError.retryable && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void submitSignup()}
                    className="inline-flex min-h-11 items-center justify-center rounded-[12px] border border-danger/40 bg-surface px-4 text-sm font-bold text-danger hover:bg-danger-bg disabled:opacity-60"
                  >
                    إعادة المحاولة
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-[16px] bg-maroon px-6 text-base font-bold text-white hover:bg-maroon-dark disabled:opacity-60"
            >
              {submitting ? 'جار إنشاء الحساب...' : 'إنشاء حساب'}
            </button>
          </form>
        )}

        <div className="border-t border-border pt-4 text-center">
          <Link to="/shop" className="text-sm font-semibold text-muted hover:text-maroon">
            متابعة تصفح المتجر
          </Link>
        </div>
      </div>
    </div>
  );
}
