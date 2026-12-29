import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, Lock, Mail, Phone, Server, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { validateRegistration } from '../utils/validators';

export function Register() {
  const { register } = useAuth();
  const { notify } = useNotifications();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phoneNumber: '',
    password: '',
    confirmPassword: '',
  });
  const [useMockOnly, setUseMockOnly] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [createdUser, setCreatedUser] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
    setServerError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validateRegistration(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setLoading(true);
    setServerError('');
    try {
      const result = await register(form, { useMockOnly });
      setCreatedUser(result);
      notify({
        title: 'Account registered',
        message:
          result.source === 'BACKEND'
            ? 'Created in Spring Boot backend (POST /api/v1/users).'
            : 'Created in simulated local demo registry.',
        type: 'success',
      });
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setErrors(err.fieldErrors);
      }
      setServerError(err.message || 'Registration failed.');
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
                SPRING BOOT + REACT FINTECH LAB
              </div>
            </div>
          </div>

          <h2 style={{ fontSize: '2.05rem', lineHeight: 1.2, margin: '0 0 16px', fontWeight: 700 }}>
            Create your OfflinePay account.
          </h2>
          <p style={{ color: '#cbd5e1', maxWidth: '460px', fontSize: '0.98rem', lineHeight: 1.65 }}>
            Form validation matches your Spring Boot <code>UserCreateRequest</code> DTO directly:
            2–50 character full name, valid email, 10-digit Indian mobile number (<code>6-9</code>),
            and 8–15 character password.
          </p>
        </div>

        <div
          style={{
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 'var(--radius-lg)',
            padding: '18px',
            fontSize: '0.84rem',
            color: '#e2e8f0',
          }}
        >
          <div style={{ fontWeight: 600, color: '#fff', marginBottom: '6px' }}>Backend Integration</div>
          <div>Endpoint: <code>POST /api/v1/users</code></div>
          <div>Status Returned: <code>201 Created</code> with <code>UserStatus.PENDING</code></div>
          <div>Duplicate email/phone returns <code>409 Conflict</code>.</div>
        </div>
      </section>

      <section className="auth-form-panel">
        <div className="auth-card" style={{ maxWidth: '480px' }}>
          <div style={{ marginBottom: '20px' }}>
            <h1 style={{ margin: '0 0 6px', fontSize: '1.45rem', fontWeight: 700 }}>Create Account</h1>
            <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '0.88rem' }}>
              Register via Spring Boot API or simulated demo mode.
            </p>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 12px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--color-bg-subtle)',
              marginBottom: '16px',
              fontSize: '0.83rem',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
              <Server size={15} />
              {useMockOnly ? 'Mode: Mock Service Only' : 'Mode: Real Spring Boot API'}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setUseMockOnly((prev) => !prev);
                setServerError('');
              }}
            >
              Switch to {useMockOnly ? 'Backend API' : 'Mock Mode'}
            </button>
          </div>

          {createdUser ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="alert alert-success">
                <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div style={{ fontWeight: 700 }}>Registration Successful</div>
                  <div style={{ fontSize: '0.84rem', marginTop: '4px' }}>
                    User <strong>{createdUser.user.fullName}</strong> (#{createdUser.user.id}) created
                    with initial status <strong>{createdUser.user.status}</strong> (
                    {createdUser.source === 'BACKEND' ? 'Spring Boot MySQL' : 'Simulated Registry'}).
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={() => navigate('/login')}
              >
                Proceed to Sign In
              </button>
            </div>
          ) : (
            <>
              {serverError && (
                <div className="alert alert-danger" style={{ marginBottom: '16px', flexDirection: 'column', gap: '8px' }}>
                  <span>{serverError}</span>
                  {!useMockOnly && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setUseMockOnly(true);
                        setServerError('');
                      }}
                    >
                      Switch to Mock Simulation Mode instead
                    </button>
                  )}
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="reg-fullName">Full Name</label>
                  <div className="input-wrap">
                    <span className="input-icon-left"><User size={16} /></span>
                    <input
                      id="reg-fullName"
                      name="fullName"
                      type="text"
                      placeholder="Aarav Sharma"
                      value={form.fullName}
                      onChange={handleChange}
                      className={`input input-with-icon ${errors.fullName ? 'input-error' : ''}`}
                    />
                  </div>
                  {errors.fullName && <span className="field-error">{errors.fullName}</span>}
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="reg-email">Email Address</label>
                  <div className="input-wrap">
                    <span className="input-icon-left"><Mail size={16} /></span>
                    <input
                      id="reg-email"
                      name="email"
                      type="email"
                      placeholder="aarav@example.com"
                      value={form.email}
                      onChange={handleChange}
                      className={`input input-with-icon ${errors.email ? 'input-error' : ''}`}
                    />
                  </div>
                  {errors.email && <span className="field-error">{errors.email}</span>}
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="reg-phone">Phone Number</label>
                  <div className="input-wrap">
                    <span className="input-icon-left"><Phone size={16} /></span>
                    <input
                      id="reg-phone"
                      name="phoneNumber"
                      type="tel"
                      maxLength={10}
                      placeholder="9876543210"
                      value={form.phoneNumber}
                      onChange={handleChange}
                      className={`input input-with-icon ${errors.phoneNumber ? 'input-error' : ''}`}
                    />
                  </div>
                  <span className="field-hint">10-digit Indian mobile number starting with 6–9</span>
                  {errors.phoneNumber && <span className="field-error">{errors.phoneNumber}</span>}
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="reg-password">Password</label>
                  <div className="input-wrap">
                    <span className="input-icon-left"><Lock size={16} /></span>
                    <input
                      id="reg-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="8 to 15 characters"
                      value={form.password}
                      onChange={handleChange}
                      className={`input input-with-icon input-with-action ${errors.password ? 'input-error' : ''}`}
                    />
                    <button
                      type="button"
                      className="input-action-right"
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {errors.password && <span className="field-error">{errors.password}</span>}
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="reg-confirm">Confirm Password</label>
                  <div className="input-wrap">
                    <span className="input-icon-left"><Lock size={16} /></span>
                    <input
                      id="reg-confirm"
                      name="confirmPassword"
                      type={showConfirm ? 'text' : 'password'}
                      placeholder="Re-enter password"
                      value={form.confirmPassword}
                      onChange={handleChange}
                      className={`input input-with-icon input-with-action ${errors.confirmPassword ? 'input-error' : ''}`}
                    />
                    <button
                      type="button"
                      className="input-action-right"
                      onClick={() => setShowConfirm((p) => !p)}
                      aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {errors.confirmPassword && <span className="field-error">{errors.confirmPassword}</span>}
                </div>

                <button type="submit" className="btn btn-primary btn-lg" disabled={loading}>
                  {loading ? 'Creating Account...' : 'Create Account'}
                </button>
              </form>
            </>
          )}

          <p style={{ marginTop: '18px', textAlign: 'center', fontSize: '0.88rem', color: 'var(--color-text-secondary)' }}>
            Already have an account?{' '}
            <Link to="/login" style={{ color: 'var(--color-primary)', fontWeight: 600 }}>
              Sign in
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
