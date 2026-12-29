import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck, Smartphone, WifiOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { validateLogin } from '../../utils/validators';
import { API_BASE_URL } from '../../api/axiosClient';
import { Button } from '../../components/common/Button';

export function LoginPage() {
  const { login, enterDemoMode, isLoading, sessionExpired, clearExpiredBanner } = useAuth();
  const { notify } = useNotification();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    clearExpiredBanner();

    const errors = validateLogin({ email, password });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    try {
      await login({ email, password, rememberMe });
      notify({
        title: 'Signed in',
        message: 'Authenticated successfully with the OfflinePay backend.',
        tone: 'success',
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setFormError(err?.message || 'Unable to sign in. Verify your credentials and backend status.');
    }
  };

  const handleEnterDemo = (role) => {
    enterDemoMode(role);
    notify({
      title: 'Demonstration Mode Active',
      message: 'Previewing OfflinePay locally with clearly labeled demo data.',
      tone: 'info',
    });
    navigate('/dashboard', { replace: true });
  };

  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[1.08fr_1fr]">
      {/* Left Navy Showcase */}
      <aside className="hidden flex-col justify-between bg-navy-900 p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 ring-1 ring-white/20">
            <ShieldCheck className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="text-lg font-semibold tracking-tight">OfflinePay</div>
            <div className="text-[11px] font-medium tracking-wider text-slate-400 uppercase">
              Offline-First Digital Wallet
            </div>
          </div>
        </div>

        <div className="max-w-md space-y-6">
          <h2 className="text-3xl leading-tight font-semibold tracking-tight text-white">
            Cryptographically signed payments that work without internet.
          </h2>
          <p className="text-sm leading-relaxed text-slate-300">
            Built for resilient peer-to-peer and merchant transfers using Web Crypto ECDSA P-256 signatures, non-extractable browser keys, and IndexedDB persistence.
          </p>

          <div className="space-y-3 pt-2">
            {[
              { icon: KeyRound, title: 'ECDSA P-256 Device Keys', desc: 'Private keys stay non-extractable inside IndexedDB.' },
              { icon: WifiOff, title: 'Offline-First Verification', desc: 'Verify signed QR packets locally and queue as PENDING.' },
              { icon: Smartphone, title: 'Explicit Settlement Control', desc: 'Never auto-settles until reconciled by Spring Boot.' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-600/30 text-indigo-200">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white">{item.title}</div>
                    <div className="mt-0.5 text-xs text-slate-400">{item.desc}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-white/10 pt-5 text-xs text-slate-400">
          <span>Spring Boot · JWT · Web Crypto API</span>
          <span className="font-mono">{API_BASE_URL}</span>
        </div>
      </aside>

      {/* Right Sign-in Form */}
      <main className="flex items-center justify-center bg-[#f6f8fb] px-5 py-10 sm:px-8">
        <div className="w-full max-w-md space-y-6">
          {/* Mobile Brand */}
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-900 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <span className="text-base font-semibold text-slate-900">OfflinePay</span>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8">
            <div className="mb-6">
              <h1 className="text-xl font-semibold tracking-tight text-slate-900">Sign in to OfflinePay</h1>
              <p className="mt-1 text-xs text-slate-500">
                Authenticate via your Spring Boot backend account (<code className="font-mono text-[11px]">POST /auth/login</code>)
              </p>
            </div>

            {sessionExpired && (
              <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>Your session has expired. Please sign in again to continue.</span>
              </div>
            )}

            {formError && (
              <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800" role="alert">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label htmlFor="login-email" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
                    }}
                    placeholder="you@example.com"
                    className={`w-full rounded-lg border py-2.5 pr-3 pl-9 text-sm text-slate-900 transition-colors focus:outline-none focus:ring-2 ${
                      fieldErrors.email
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                        : 'border-slate-300 focus:border-brand-600 focus:ring-brand-600/20'
                    }`}
                  />
                </div>
                {fieldErrors.email && <p className="mt-1 text-xs text-rose-600">{fieldErrors.email}</p>}
              </div>

              <div>
                <label htmlFor="login-password" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: '' }));
                    }}
                    placeholder="Enter your password"
                    className={`w-full rounded-lg border py-2.5 pr-10 pl-9 text-sm text-slate-900 transition-colors focus:outline-none focus:ring-2 ${
                      fieldErrors.password
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                        : 'border-slate-300 focus:border-brand-600 focus:ring-brand-600/20'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {fieldErrors.password && <p className="mt-1 text-xs text-rose-600">{fieldErrors.password}</p>}
              </div>

              <div className="flex items-center justify-between text-xs">
                <label className="flex cursor-pointer items-center gap-2 text-slate-600">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  Keep session across browser restarts
                </label>
              </div>

              <Button type="submit" loading={isLoading} className="w-full py-2.5" icon={ArrowRight}>
                Sign in with Backend
              </Button>
            </form>

            <div className="mt-6 border-t border-slate-200 pt-5">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  Offline UI Preview
                </span>
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700">
                  Not Real Auth
                </span>
              </div>
              <p className="mb-3 text-xs text-slate-500">
                No running backend? Explore all screens, real Web Crypto signing, QR scanning, and IndexedDB persistence using clearly labeled demo data.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" size="sm" onClick={() => handleEnterDemo('USER')}>
                  Preview as User
                </Button>
                <Button variant="secondary" size="sm" onClick={() => handleEnterDemo('ADMIN')}>
                  Preview as Admin
                </Button>
              </div>
            </div>
          </div>

          <p className="text-center text-xs text-slate-600">
            Don&apos;t have an account?{' '}
            <Link to="/register" className="font-semibold text-brand-600 hover:text-brand-700">
              Create account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
