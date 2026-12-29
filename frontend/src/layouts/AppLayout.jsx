import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  ArrowLeftRight,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNetwork } from '../context/NetworkContext';
import { useWallet } from '../context/WalletContext';
import { getInitials } from '../utils/formatters';
import { Badge } from '../components/common/Badge';

const PAGE_TITLES = {
  '/dashboard': { title: 'Dashboard', subtitle: 'Account balances, offline wallet status, and recent activity' },
  '/wallet': { title: 'Offline Wallet', subtitle: 'Manage offline reserves, limits, and wallet transfers' },
  '/authorizations': { title: 'Offline Authorization', subtitle: 'Issue, monitor, and revoke device spending limits' },
  '/payments': { title: 'QR Payment', subtitle: 'Sign and broadcast offline packets or verify incoming QR codes' },
  '/transactions': { title: 'Transaction History', subtitle: 'Inspect local verification, pending sync, and settlement status' },
  '/devices': { title: 'Device Management', subtitle: 'ECDSA P-256 browser keys and registered devices' },
  '/admin': { title: 'Admin Overview', subtitle: 'System-wide monitoring for users, wallets, devices, and payments' },
};

export function AppLayout() {
  const { user, isDemoMode, isAdmin, switchDemoRole, logout } = useAuth();
  const { isOnline, browserOnline, simulatedOffline, toggleSimulatedOffline, swStatus } = useNetwork();
  const { pendingSyncCount, storageError } = useWallet();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  const meta = PAGE_TITLES[location.pathname] || PAGE_TITLES['/dashboard'];

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/wallet', label: 'Offline Wallet', icon: Wallet },
    { to: '/authorizations', label: 'Authorizations', icon: KeyRound },
    { to: '/payments', label: 'QR Payment', icon: QrCode },
    {
      to: '/transactions',
      label: 'Transactions',
      icon: ArrowLeftRight,
      badge: pendingSyncCount > 0 ? pendingSyncCount : null,
    },
    { to: '/devices', label: 'Devices', icon: Smartphone },
    ...(isAdmin ? [{ to: '/admin', label: 'Admin Panel', icon: ShieldAlert }] : []),
  ];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm ring-1 ring-white/15">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight text-white">OfflinePay</div>
            <div className="text-[11px] font-medium tracking-wider text-slate-400 uppercase">
              Offline Wallet
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-600/20 text-white ring-1 ring-brand-500/35'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0 opacity-90" />
              <span className="truncate">{item.label}</span>
              {item.badge !== null && item.badge !== undefined && (
                <span className="ml-auto rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-semibold text-navy-950">
                  {item.badge}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom Controls */}
      <div className="space-y-3 border-t border-white/10 p-3">
        {/* Offline simulation toggle for testing offline-first behavior */}
        <button
          type="button"
          onClick={toggleSimulatedOffline}
          className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
            isOnline
              ? 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
              : 'border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/20'
          }`}
        >
          <span className="flex items-center gap-2">
            {isOnline ? <Wifi className="h-3.5 w-3.5 text-emerald-400" /> : <WifiOff className="h-3.5 w-3.5 text-amber-300" />}
            {simulatedOffline ? 'Simulated Offline' : browserOnline ? 'Online Mode' : 'No Internet'}
          </span>
          <span className="text-[10px] tracking-wide uppercase opacity-75">
            {simulatedOffline ? 'Resume' : 'Test'}
          </span>
        </button>

        {/* Demo Role Switcher (strictly UI visibility preview in Demo Mode) */}
        {isDemoMode && (
          <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2">
            <div className="mb-1.5 flex items-center justify-between text-[10px] font-medium tracking-wider text-slate-400 uppercase">
              <span>Demo View Role</span>
              <span className="text-amber-300">{user?.role}</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {['USER', 'ADMIN'].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => switchDemoRole(r)}
                  className={`rounded-md py-1 text-[11px] font-medium transition-colors ${
                    user?.role === r
                      ? 'bg-brand-600 text-white'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* User profile + Logout */}
        <div className="flex items-center gap-2.5 rounded-lg bg-white/5 px-2.5 py-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-500/30 text-xs font-semibold text-indigo-200 ring-1 ring-brand-400/40">
            {getInitials(user?.fullName)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-medium text-white">{user?.fullName}</div>
            <div className="truncate text-[11px] text-slate-400">{user?.email}</div>
          </div>
          <button
            type="button"
            onClick={() => logout()}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-rose-300"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center justify-between px-1 text-[10px] text-slate-500">
          <span>SW: {swStatus === 'active' ? 'Cached' : swStatus === 'dev-skipped' ? 'Prod only' : swStatus}</span>
          <span>ECDSA P-256</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f6f8fb]">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 bg-navy-900 lg:block">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-navy-950/60 backdrop-blur-[2px]"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-64 bg-navy-900 shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold tracking-tight text-slate-900">
                {meta.title}
              </h1>
              <p className="hidden truncate text-xs text-slate-500 sm:block">{meta.subtitle}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isDemoMode && (
              <Badge tone="warning" dot className="hidden sm:inline-flex">
                Demonstration Mode
              </Badge>
            )}
            <Badge tone={isOnline ? 'success' : 'danger'} dot>
              {isOnline ? 'Online' : simulatedOffline ? 'Offline (Sim)' : 'Offline'}
            </Badge>
          </div>
        </header>

        {/* Global Banners */}
        <div className="space-y-2 px-4 pt-4 sm:px-6 lg:px-8">
          {!isOnline && (
            <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              <WifiOff className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                You are working offline. Signed QR generation, local verification, and IndexedDB storage remain available. Pending payments are never discarded or auto-settled on reconnect.
              </span>
            </div>
          )}
          {isDemoMode && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2 text-xs text-indigo-900">
              <span>
                <strong>Demonstration Mode Active:</strong> Wallet balances, authorizations, and historical entries shown here are simulated locally for previewing — they do not represent real bank funds or live backend records.
              </span>
              <span className="font-mono text-[11px] text-indigo-700">IndexedDB: OfflinePayDB v4</span>
            </div>
          )}
          {storageError && (
            <div className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
              <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
              <span>IndexedDB Warning: {storageError}</span>
            </div>
          )}
        </div>

        {/* Page Body */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
