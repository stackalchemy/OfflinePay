import { useNavigate } from 'react-router-dom';
import { LogOut, Moon, Server, Shield, Sun, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL } from '../services/api';
import { StatusBadge } from '../components/common/StatusBadge';
import { formatDateTime, getUpiHandle } from '../utils/formatters';

export function Settings() {
  const { user, theme, toggleTheme, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="grid-2">
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div className="card-header" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="card-title">User Profile</h2>
            <p className="card-subtitle">Account metadata from registration / session</p>
          </div>
          <User size={20} style={{ color: 'var(--color-primary)' }} />
        </div>

        <div style={{ display: 'grid', gap: '12px', fontSize: '0.9rem' }}>
          <InfoRow label="Full Name" value={user?.fullName || '—'} />
          <InfoRow label="Email" value={user?.email || '—'} />
          <InfoRow label="Phone Number" value={user?.phoneNumber || '—'} mono />
          <InfoRow label="OfflinePay Handle" value={getUpiHandle(user?.phoneNumber || user?.email)} mono />
          <InfoRow label="Account ID" value={user?.id ? `#${user.id}` : '—'} mono />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '8px', borderBottom: '1px dashed var(--color-border)' }}>
            <span style={{ color: 'var(--color-text-muted)' }}>Account Status</span>
            <StatusBadge status={user?.status || 'PENDING'} />
          </div>
          <InfoRow label="Created At" value={formatDateTime(user?.createdAt)} />
        </div>
      </section>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="card-header" style={{ marginBottom: 0 }}>
            <div>
              <h2 className="card-title">Appearance & Session</h2>
              <p className="card-subtitle">Theme preference and sign-out controls</p>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--color-bg-subtle)',
            }}
          >
            <div>
              <div style={{ fontWeight: 600 }}>Color Theme</div>
              <div style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
                Currently using {theme === 'dark' ? 'Dark' : 'Light'} mode
              </div>
            </div>
            <button type="button" className="btn btn-secondary" onClick={toggleTheme}>
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
              Switch to {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
          </div>

          <button type="button" className="btn btn-danger" onClick={handleLogout}>
            <LogOut size={16} /> Logout of OfflinePay
          </button>
        </section>

        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="card-header" style={{ marginBottom: 0 }}>
            <div>
              <h2 className="card-title">Application & Backend Integration</h2>
              <p className="card-subtitle">OfflinePay v1.0.0 · Educational Payment Simulation</p>
            </div>
            <Server size={18} style={{ color: 'var(--color-primary)' }} />
          </div>

          <div style={{ fontSize: '0.85rem', display: 'grid', gap: '8px' }}>
            <InfoRow label="API Base URL" value={API_BASE_URL || 'Vite Dev Proxy (/api -> :8080)'} mono />
            <InfoRow label="Live Backend Endpoint" value="POST /api/v1/users" mono />
            <InfoRow label="Simulated Modules" value="Auth Login, Wallet, Payments, Txns, Sync" />
          </div>

          <div className="alert alert-info" style={{ fontSize: '0.81rem' }}>
            <Shield size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>
              OfflinePay is an educational UPI-inspired simulation platform and does not process
              real banking or NPCI/UPI settlements.
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}

function InfoRow({ label, value, mono = false }) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        gap: '12px',
        paddingBottom: '8px',
        borderBottom: '1px dashed var(--color-border)',
      }}
    >
      <span style={{ color: 'var(--color-text-muted)' }}>{label}</span>
      <span className={mono ? 'mono' : ''} style={{ fontWeight: 600, textAlign: 'right' }}>
        {value}
      </span>
    </div>
  );
}
