import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Info, Lock, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { mockService } from '../services/mockService';
import { validateLogin } from '../utils/validators';

export function Login() {
  const { login } = useAuth();
  const { notify } = useNotifications();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    identifier: '',
    password: '',
    rememberMe: true,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  const demoHint = mockService.getDemoCredentialsHint();

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
    setServerError('');
  };

  const fillDemo = () => {
    setForm((prev) => ({
      ...prev,
      identifier: demoHint.identifier,
      password: 'Password123',
    }));
    setErrors({});
    setServerError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validateLogin(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setLoading(true);
    setServerError('');
    try {
      await login(form);
      notify({
        title: 'Signed in to OfflinePay',
        message: 'Welcome back to your simulation workspace.',
        type: 'success',
      });
      navigate('/dashboard');
    } catch (err) {
      setServerError(err.message || 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <section className="auth-showcase">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '36px' }}>
            <div className="brand-mark">
              <ShieldCheck size={22} />
            </div>
            <div>
              <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>OfflinePay</div>
              <div style={{ fontSize: '0.78rem', color: '#a5b4fc', letterSpacing: '0.05em' }}>
                UPI-INSPIRED OFFLINE SIMULATION
              </div>
            </div>
          </div>

          <h2 style={{ fontSize: '2.1rem', lineHeight: 1.2, margin: '0 0 16px', fontWeight: 700 }}>
            Resilient payments, even when connectivity drops.
          </h2>
          <p style={{ color: '#cbd5e1', maxWidth: '460px', fontSize: '1rem', lineHeight: 1.65 }}>
            Initiate simulated UPI transfers, generate cryptographically signed QR payment requests,
            queue transactions in IndexedDB while offline, and reconcile idempotently when back online.
          </p>
        </div>

        <div
          style={{
            display: 'grid',
            gap: '12px',
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 'var(--radius-lg)',
            padding: '18px',
            fontSize: '0.86rem',
            color: '#e2e8f0',
          }}
        >
          <div style={{ fontWeight: 600, color: '#fff' }}>Honest Offline Architecture</div>
          <div>• Queued payments stay PENDING until verified by the backend.</div>
          <div>• Idempotency keys and SHA-256 digests prevent duplicate settlement.</div>
          <div>• Zero passwords or access tokens are ever stored in IndexedDB.</div>
        </div>
      </section>

      <section className="auth-form-panel">
        <div className="auth-card">
          <div style={{ marginBottom: '22px' }}>
            <h1 style={{ margin: '0 0 6px', fontSize: '1.45rem', fontWeight: 700 }}>Sign in to OfflinePay</h1>
            <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '0.88rem' }}>
              Enter your registered email or 10-digit mobile number.
            </p>
          </div>

          <div className="alert alert-info" style={{ marginBottom: '18px' }}>
            <Info size={17} style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ fontSize: '0.81rem' }}>
              <strong>Simulated Session Mode:</strong> Your Spring Boot backend currently exposes{' '}
              <code>POST /api/v1/users</code> for registration. Login uses the isolated mock auth
              service.{' '}
              <button
                type="button"
                onClick={fillDemo}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  color: 'var(--color-primary)',
                  fontWeight: 600,
                  textDecoration: 'underline',
                }}
              >
                Fill demo account
              </button>
            </div>
          </div>

          {serverError && (
            <div className="alert alert-danger" style={{ marginBottom: '16px' }}>
              <span>{serverError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="login-identifier">
                Email or Phone Number
              </label>
              <div className="input-wrap">
                <span className="input-icon-left">
                  <Mail size={16} />
                </span>
                <input
                  id="login-identifier"
                  name="identifier"
                  type="text"
                  autoComplete="username"
                  placeholder="aarav.sharma@offlinepay.dev or 9876543210"
                  value={form.identifier}
                  onChange={handleChange}
                  className={`input input-with-icon ${errors.identifier ? 'input-error' : ''}`}
                />
              </div>
              {errors.identifier && <span className="field-error">{errors.identifier}</span>}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="login-password">
                Password
              </label>
              <div className="input-wrap">
                <span className="input-icon-left">
                  <Lock size={16} />
                </span>
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter password"
                  value={form.password}
                  onChange={handleChange}
                  className={`input input-with-icon input-with-action ${errors.password ? 'input-error' : ''}`}
                />
                <button
                  type="button"
                  className="input-action-right"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {errors.password && <span className="field-error">{errors.password}</span>}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.86rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  name="rememberMe"
                  checked={form.rememberMe}
                  onChange={handleChange}
                />
                <span>Remember me</span>
              </label>

              <button
                type="button"
                onClick={fillDemo}
                className="btn btn-ghost btn-sm"
                style={{ color: 'var(--color-primary)' }}
              >
                <Sparkles size={14} /> Demo User
              </button>
            </div>

            <button type="submit" className="btn btn-primary btn-lg" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <p style={{ marginTop: '20px', textAlign: 'center', fontSize: '0.88rem', color: 'var(--color-text-secondary)' }}>
            New to OfflinePay?{' '}
            <Link to="/register" style={{ color: 'var(--color-primary)', fontWeight: 600 }}>
              Create an account
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
