import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Lock, Mail, Phone, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { validateRegistration } from '../../utils/validators';
import { Button } from '../../components/common/Button';

export function RegisterPage() {
  const { register, isLoading } = useAuth();
  const { notify } = useNotification();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phoneNumber: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [createdUser, setCreatedUser] = useState(null);

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    if (fieldErrors[field]) setFieldErrors((prev) => ({ ...prev, [field]: '' }));
    if (formError) setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const errors = validateRegistration(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    try {
      const { user } = await register({
        fullName: form.fullName,
        email: form.email,
        phoneNumber: form.phoneNumber,
        password: form.password,
      });
      setCreatedUser(user);
      notify({
        title: 'Account created',
        message: 'Registered with the Spring Boot backend. You can now sign in.',
        tone: 'success',
      });
    } catch (err) {
      if (err?.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setFieldErrors(err.fieldErrors);
      }
      setFormError(err?.message || 'Registration failed. Please check the form and backend connection.');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f6f8fb] px-5 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-900 text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <span className="text-lg font-semibold tracking-tight text-slate-900">OfflinePay</span>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8">
          {createdUser ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-slate-900">Registration Successful</h1>
                <p className="mt-1 text-xs text-slate-500">
                  Your account has been created via <code className="font-mono">POST /api/v1/users</code>.
                </p>
              </div>
              <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50 px-4 py-1 text-left text-xs">
                <div className="flex justify-between py-2">
                  <dt className="text-slate-500">Full Name</dt>
                  <dd className="font-medium text-slate-900">{createdUser.fullName}</dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-slate-500">Email</dt>
                  <dd className="font-medium text-slate-900">{createdUser.email}</dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-slate-500">Phone</dt>
                  <dd className="font-mono text-slate-900">{createdUser.phoneNumber}</dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-slate-500">Status</dt>
                  <dd className="font-medium text-amber-700">{createdUser.status || 'PENDING'}</dd>
                </div>
              </dl>
              <Button className="w-full" onClick={() => navigate('/login')}>
                Proceed to Sign In
              </Button>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <h1 className="text-xl font-semibold tracking-tight text-slate-900">Create your account</h1>
                <p className="mt-1 text-xs text-slate-500">
                  Submits directly to Spring Boot (<code className="font-mono text-[11px]">POST /users</code>)
                </p>
              </div>

              {formError && (
                <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800" role="alert">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div>
                  <label htmlFor="reg-name" className="mb-1.5 block text-xs font-medium text-slate-700">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="reg-name"
                      type="text"
                      value={form.fullName}
                      onChange={handleChange('fullName')}
                      placeholder="Aarav Sharma"
                      className={`w-full rounded-lg border py-2.5 pr-3 pl-9 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                        fieldErrors.fullName
                          ? 'border-rose-400 focus:ring-rose-500/20'
                          : 'border-slate-300 focus:border-brand-600 focus:ring-brand-600/20'
                      }`}
                    />
                  </div>
                  {fieldErrors.fullName && <p className="mt-1 text-xs text-rose-600">{fieldErrors.fullName}</p>}
                </div>

                <div>
                  <label htmlFor="reg-email" className="mb-1.5 block text-xs font-medium text-slate-700">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="reg-email"
                      type="email"
                      value={form.email}
                      onChange={handleChange('email')}
                      placeholder="you@example.com"
                      className={`w-full rounded-lg border py-2.5 pr-3 pl-9 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                        fieldErrors.email
                          ? 'border-rose-400 focus:ring-rose-500/20'
                          : 'border-slate-300 focus:border-brand-600 focus:ring-brand-600/20'
                      }`}
                    />
                  </div>
                  {fieldErrors.email && <p className="mt-1 text-xs text-rose-600">{fieldErrors.email}</p>}
                </div>

                <div>
                  <label htmlFor="reg-phone" className="mb-1.5 block text-xs font-medium text-slate-700">
                    Mobile Number
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="reg-phone"
                      type="tel"
                      maxLength={10}
                      value={form.phoneNumber}
                      onChange={handleChange('phoneNumber')}
                      placeholder="9876543210"
                      className={`w-full rounded-lg border py-2.5 pr-3 pl-9 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                        fieldErrors.phoneNumber
                          ? 'border-rose-400 focus:ring-rose-500/20'
                          : 'border-slate-300 focus:border-brand-600 focus:ring-brand-600/20'
                      }`}
                    />
                  </div>
                  {fieldErrors.phoneNumber ? (
                    <p className="mt-1 text-xs text-rose-600">{fieldErrors.phoneNumber}</p>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-400">10-digit Indian mobile number starting with 6–9</p>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="reg-pass" className="mb-1.5 block text-xs font-medium text-slate-700">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="reg-pass"
                        type={showPassword ? 'text' : 'password'}
                        value={form.password}
                        onChange={handleChange('password')}
                        placeholder="8–15 chars"
                        className={`w-full rounded-lg border py-2.5 pr-8 pl-9 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                          fieldErrors.password
                            ? 'border-rose-400 focus:ring-rose-500/20'
                            : 'border-slate-300 focus:border-brand-600 focus:ring-brand-600/20'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                        aria-label="Toggle password visibility"
                      >
                        {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                    {fieldErrors.password && <p className="mt-1 text-xs text-rose-600">{fieldErrors.password}</p>}
                  </div>

                  <div>
                    <label htmlFor="reg-confirm" className="mb-1.5 block text-xs font-medium text-slate-700">
                      Confirm
                    </label>
                    <input
                      id="reg-confirm"
                      type={showPassword ? 'text' : 'password'}
                      value={form.confirmPassword}
                      onChange={handleChange('confirmPassword')}
                      placeholder="Repeat"
                      className={`w-full rounded-lg border px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                        fieldErrors.confirmPassword
                          ? 'border-rose-400 focus:ring-rose-500/20'
                          : 'border-slate-300 focus:border-brand-600 focus:ring-brand-600/20'
                      }`}
                    />
                    {fieldErrors.confirmPassword && (
                      <p className="mt-1 text-xs text-rose-600">{fieldErrors.confirmPassword}</p>
                    )}
                  </div>
                </div>

                <Button type="submit" loading={isLoading} className="w-full py-2.5">
                  Create Account
                </Button>
              </form>
            </>
          )}
        </div>

        <p className="text-center text-xs text-slate-600">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
