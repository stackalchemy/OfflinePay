import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Clock3,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Settings,
  ShieldCheck,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/send', label: 'Send Money', icon: ArrowUpRight },
  { to: '/receive', label: 'Receive Money', icon: ArrowDownLeft },
  { to: '/scan', label: 'Scan QR', icon: QrCode },
  { to: '/transactions', label: 'Transactions', icon: Clock3 },
  { to: '/offline-payments', label: 'Offline Payments', icon: WifiOff, hasQueueBadge: true },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const ROUTE_TITLES = {
  '/dashboard': 'Overview Dashboard',
  '/send': 'Send Money',
  '/receive': 'Receive Money & QR',
  '/scan': 'Scan Payment QR',
  '/transactions': 'Transaction History',
  '/offline-payments': 'Offline Queue & Sync',
  '/settings': 'Account Settings',
};

export function AppLayout() {
  const { user, logout } = useAuth();
  const { isOnline, browserOnline, simulatedOffline, toggleSimulatedOffline, pendingQueueCount } =
    useNetwork();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const pageTitle = ROUTE_TITLES[location.pathname] || 'OfflinePay';

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="app-shell">
      <div
        className={`sidebar-overlay ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-brand">
          <div className="brand-mark">
            <ShieldCheck size={20} />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="brand-title">OfflinePay</div>
            <div className="brand-sub">Simulation Core</div>
          </div>
          <button
            type="button"
            className="mobile-menu-btn"
            style={{ background: 'transparent', borderColor: 'rgba(255,255,255,0.2)', color: '#fff' }}
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              >
                <Icon size={18} />
                <span>{item.label}</span>
                {item.hasQueueBadge && pendingQueueCount > 0 && (
                  <span className="nav-badge" title="Pending local offline payments">
                    {pendingQueueCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(255,255,255,0.05)',
              fontSize: '0.8rem',
            }}
          >
            <div style={{ fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user?.fullName || 'OfflinePay User'}
            </div>
            <div className="mono" style={{ color: '#94a3b8', fontSize: '0.74rem' }}>
              {user?.phoneNumber || user?.email}
            </div>
          </div>

          <button type="button" className="nav-item" onClick={handleLogout} style={{ color: '#fda4af' }}>
            <LogOut size={18} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>
            <h1 className="topbar-title">{pageTitle}</h1>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              onClick={toggleSimulatedOffline}
              className={`badge ${isOnline ? 'badge-success' : 'badge-warning'}`}
              style={{ cursor: 'pointer', padding: '6px 12px' }}
              title="Toggle simulated offline mode to test IndexedDB queueing"
            >
              {isOnline ? <Wifi size={14} /> : <WifiOff size={14} />}
              <span>
                {!browserOnline
                  ? 'Browser Offline'
                  : simulatedOffline
                    ? 'Simulated Offline'
                    : 'Online · Click to Simulate Offline'}
              </span>
            </button>

            {pendingQueueCount > 0 && (
              <NavLink to="/offline-payments" className="badge badge-info" style={{ padding: '6px 12px' }}>
                {pendingQueueCount} Queued Offline
              </NavLink>
            )}
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
