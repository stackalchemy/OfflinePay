import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  KeyRound,
  Lock,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wallet,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { useWallet } from '../../context/WalletContext';
import { Card, CardHeader, StatCard } from '../../components/common/Card';
import { Badge, DemoBadge } from '../../components/common/Badge';
import { EmptyState } from '../../components/common/EmptyState';
import {
  formatCurrency,
  formatDateTime,
  PAYMENT_STATUS_META,
  truncateId,
} from '../../utils/formatters';

export function DashboardPage() {
  const { user, isDemoMode } = useAuth();
  const { isOnline } = useNetwork();
  const {
    walletSummary,
    walletLoading,
    walletError,
    walletNotFound,
    account,
    accountLoading,
    accountError,
    refreshAccount,
    authorizations,
    allTransactions,
    pendingSyncCount,
    currentDevice,
    hasLocalKeyPair,
  } = useWallet();

  const offlineBalanceValue = isDemoMode
    ? walletSummary
      ? formatCurrency(walletSummary.walletBalance)
      : '—'
    : walletLoading
      ? 'Loading…'
      : walletNotFound
        ? 'Not created'
        : walletSummary && walletSummary.walletBalance !== null
          ? formatCurrency(walletSummary.walletBalance)
          : '—';

  const offlineBalanceSublabel = isDemoMode
    ? walletSummary
      ? `Limit: ${formatCurrency(walletSummary.maxWalletBalance)}`
      : '—'
    : walletLoading
      ? 'Fetching from /offline-wallet'
      : walletNotFound
        ? 'Create wallet on Offline Wallet page'
        : walletError
          ? 'Failed to load wallet'
          : walletSummary?.maxWalletBalance !== null && walletSummary?.maxWalletBalance !== undefined
            ? `Limit: ${formatCurrency(walletSummary.maxWalletBalance)}`
            : 'Limit: Not available';

  const offlineBalanceBadge = isDemoMode ? null : walletLoading ? (
    <Badge tone="info">Loading</Badge>
  ) : walletNotFound ? (
    <Badge tone="warning">Not created</Badge>
  ) : walletError && !walletSummary ? (
    <Badge tone="danger">Error</Badge>
  ) : walletSummary ? (
    <Badge tone="success" dot>Live</Badge>
  ) : null;

  const mainBalanceValue = isDemoMode
    ? walletSummary
      ? formatCurrency(walletSummary.mainAccountBalance)
      : '—'
    : accountLoading
      ? 'Loading…'
      : account && account.balance !== null
        ? formatCurrency(account.balance)
        : '—';

  const mainBalanceSublabel = isDemoMode
    ? 'Linked funding account'
    : accountLoading
      ? 'Fetching from /api/v1/accounts/me'
      : accountError
        ? 'Failed to load live balance'
        : account?.accountNumber
          ? `Account ${account.accountNumber}`
          : 'Main account balance';

  const mainBalanceBadge = isDemoMode ? (
    <DemoBadge />
  ) : accountLoading ? (
    <Badge tone="info">Loading</Badge>
  ) : accountError ? (
    <Badge tone="danger">Error</Badge>
  ) : account ? (
    <Badge tone="success" dot>Live</Badge>
  ) : (
    <Badge tone="neutral">Unavailable</Badge>
  );

  const displayedAccountNumber = isDemoMode
    ? user?.accountNumber || '—'
    : accountLoading
      ? 'Loading…'
      : account?.accountNumber || 'Unavailable';

  const displayedAccountStatus = isDemoMode
    ? user?.status || 'ACTIVE'
    : accountLoading
      ? 'LOADING'
      : account?.status || 'UNAVAILABLE';

  const activeAuthCount = authorizations.filter((a) => a.status === 'ACTIVE').length;

  const recentTxns = allTransactions.slice(0, 5);

  const chartData = useMemo(() => {
    const days = ['Day -5', 'Day -4', 'Day -3', 'Day -2', 'Yesterday', 'Today'];
    if (!isDemoMode) {
      return days.map((label) => ({ label, amount: 0 }));
    }
    const base = [900, 1450, 750, 1800, 1200, 550];
    return days.map((label, i) => ({
      label,
      amount: base[i] + (i === 5 ? pendingSyncCount * 200 : 0),
    }));
  }, [isDemoMode, pendingSyncCount]);

  const quickActions = [
    { to: '/wallet', label: 'Load Wallet', desc: 'Move funds to offline balance', icon: Plus, tone: 'bg-indigo-50 text-brand-600' },
    { to: '/wallet', label: 'Withdraw Funds', desc: 'Return available balance', icon: ArrowDownLeft, tone: 'bg-slate-100 text-slate-700' },
    { to: '/payments?tab=send', label: 'Send Offline Pay', desc: 'Create signed payment QR', icon: ArrowUpRight, tone: 'bg-navy-900 text-white' },
    { to: '/payments?tab=receive', label: 'Receive QR', desc: 'Scan & verify signature', icon: QrCode, tone: 'bg-emerald-50 text-emerald-600' },
    { to: '/transactions', label: 'View History', desc: 'Pending & settled records', icon: ArrowLeftRight, tone: 'bg-amber-50 text-amber-700' },
    { to: '/authorizations', label: 'Authorizations', desc: 'Manage device limits', icon: KeyRound, tone: 'bg-indigo-50 text-indigo-700' },
  ];

  return (
    <div className="space-y-6">
      {!isDemoMode && accountError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800" role="alert">
          <span>
            <strong>Unable to load main account:</strong> {accountError} Demo balances are not substituted.
          </span>
          <button
            type="button"
            onClick={refreshAccount}
            disabled={accountLoading || !isOnline}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${accountLoading ? 'animate-spin' : ''}`} />
            Retry
          </button>
        </div>
      )}

      {/* KPI Stat Grid */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Main Account Balance"
          value={mainBalanceValue}
          sublabel={mainBalanceSublabel}
          icon={Wallet}
          accent="navy"
          badge={mainBalanceBadge}
        />
        <StatCard
          label="Offline Wallet Balance"
          value={offlineBalanceValue}
          sublabel={offlineBalanceSublabel}
          icon={ShieldCheck}
          accent="brand"
          badge={offlineBalanceBadge}
        />
        <StatCard
          label="Reserved Offline"
          value={
            walletSummary?.reservedBalance !== null &&
            walletSummary?.reservedBalance !== undefined
              ? formatCurrency(walletSummary.reservedBalance)
              : walletLoading && !isDemoMode
                ? 'Loading…'
                : 'Not available'
          }
          sublabel={
            walletSummary?.reservedBalance !== null &&
            walletSummary?.reservedBalance !== undefined
              ? `${activeAuthCount} active authorization${activeAuthCount === 1 ? '' : 's'}`
              : 'Pending API'
          }
          icon={Lock}
          accent="amber"
        />
        <StatCard
          label="Available Offline"
          value={
            walletSummary?.availableBalance !== null &&
            walletSummary?.availableBalance !== undefined
              ? formatCurrency(walletSummary.availableBalance)
              : walletLoading && !isDemoMode
                ? 'Loading…'
                : 'Not available'
          }
          sublabel={
            walletSummary?.availableBalance !== null &&
            walletSummary?.availableBalance !== undefined
              ? 'Wallet − Reserved balance'
              : 'Pending API'
          }
          icon={ArrowLeftRight}
          accent="emerald"
        />
      </section>

      {/* Main Split: Chart + Account/Connection Panel */}
      <section className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader
            title="Offline Payment Activity"
            subtitle={
              isDemoMode
                ? 'Simulated 6-day offline settlement & authorization volume'
                : 'Live analytics pending backend transaction history endpoint'
            }
            action={isDemoMode ? <DemoBadge /> : null}
          />
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="offlineVol" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v) => [formatCurrency(v), 'Volume']}
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="amount"
                  stroke="#4f46e5"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#offlineVol)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="flex flex-col justify-between gap-4">
          <CardHeader
            title="Account & Wallet Status"
            subtitle="Current session, connectivity, and cryptographic readiness"
          />

          <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-1 text-xs">
            <div className="flex items-center justify-between gap-3 py-2.5">
              <dt className="text-slate-500">Account Holder</dt>
              <dd className="font-medium text-slate-900">{user?.fullName || '—'}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2.5">
              <dt className="text-slate-500">Account Number</dt>
              <dd className="font-mono font-medium text-slate-800">
                {displayedAccountNumber}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2.5">
              <dt className="text-slate-500">Account Status</dt>
              <dd>
                <Badge
                  tone={
                    displayedAccountStatus === 'ACTIVE'
                      ? 'success'
                      : displayedAccountStatus === 'LOADING'
                        ? 'info'
                        : displayedAccountStatus === 'UNAVAILABLE'
                          ? 'neutral'
                          : 'danger'
                  }
                  dot={displayedAccountStatus !== 'LOADING'}
                >
                  {displayedAccountStatus}
                </Badge>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2.5">
              <dt className="text-slate-500">Connection Status</dt>
              <dd>
                <Badge tone={isOnline ? 'success' : 'warning'} dot>
                  {isOnline ? (
                    <span className="inline-flex items-center gap-1"><Wifi className="h-3 w-3" /> Online</span>
                  ) : (
                    <span className="inline-flex items-center gap-1"><WifiOff className="h-3 w-3" /> Offline</span>
                  )}
                </Badge>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2.5">
              <dt className="text-slate-500">Wallet Status</dt>
              <dd>
                <Badge
                  tone={
                    walletSummary?.walletStatus === 'ACTIVE'
                      ? 'success'
                      : walletNotFound
                        ? 'warning'
                        : 'neutral'
                  }
                  dot
                >
                  {walletLoading && !walletSummary
                    ? 'LOADING'
                    : walletNotFound
                      ? 'NOT CREATED'
                      : walletSummary?.walletStatus || 'UNAVAILABLE'}
                </Badge>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2.5">
              <dt className="text-slate-500">Browser Device</dt>
              <dd className="inline-flex items-center gap-1.5">
                <Smartphone className="h-3.5 w-3.5 text-slate-400" />
                {currentDevice ? (
                  <Badge tone={currentDevice.status === 'ACTIVE' ? 'success' : 'danger'}>
                    {currentDevice.status}
                  </Badge>
                ) : (
                  <Link to="/devices" className="font-medium text-brand-600 hover:underline">
                    Register now
                  </Link>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2.5">
              <dt className="text-slate-500">Local Key Pair</dt>
              <dd>
                <Badge tone={hasLocalKeyPair ? 'info' : 'neutral'}>
                  {hasLocalKeyPair ? 'ECDSA P-256 Ready' : 'Not Generated'}
                </Badge>
              </dd>
            </div>
          </dl>

          <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
            <span>
              <strong>{pendingSyncCount}</strong> payment{pendingSyncCount === 1 ? '' : 's'} pending sync
            </span>
            <Link to="/transactions" className="font-semibold text-amber-800 hover:underline">
              Review →
            </Link>
          </div>
        </Card>
      </section>

      {/* Quick Actions */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Quick Actions</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.label}
                to={action.to}
                className="group flex items-center gap-3.5 rounded-xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:border-brand-200 hover:shadow-sm"
              >
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${action.tone}`}>
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-slate-900 group-hover:text-brand-700">
                    {action.label}
                  </div>
                  <div className="truncate text-xs text-slate-500">{action.desc}</div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Recent Transactions */}
      <Card>
        <CardHeader
          title="Recent Transactions"
          subtitle="Combines locally persisted offline packets and confirmed records"
          action={
            <Link to="/transactions" className="text-xs font-medium text-brand-600 hover:text-brand-700">
              View all →
            </Link>
          }
        />

        {recentTxns.length === 0 ? (
          <EmptyState
            icon={ArrowLeftRight}
            title="No transactions yet"
            description="Generate a signed offline payment QR or scan an incoming packet to see activity here."
            action={
              <Link
                to="/payments"
                className="inline-flex items-center rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-brand-700"
              >
                Go to QR Payments
              </Link>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium tracking-wider text-slate-500 uppercase">
                  <th className="py-2.5 pr-4">Payment ID</th>
                  <th className="py-2.5 pr-4">Counterparty</th>
                  <th className="py-2.5 pr-4">Direction</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4">Timestamp</th>
                  <th className="py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentTxns.map((tx) => {
                  const statusMeta = PAYMENT_STATUS_META[tx.status] || PAYMENT_STATUS_META.PENDING;
                  return (
                    <tr key={tx.paymentId} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4 font-mono text-slate-700" title={tx.paymentId}>
                        {truncateId(tx.paymentId, 8, 5)}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="font-medium text-slate-900">
                          {tx.receiverLabel || tx.receiverAccountNumber}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {tx.receiverAccountNumber}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-slate-600">
                        {tx.direction === 'RECEIVED' ? 'Received' : 'Sent'}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge tone={statusMeta.tone} dot>
                          {statusMeta.label}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-slate-500">
                        {formatDateTime(tx.receivedAt || tx.createdAt)}
                      </td>
                      <td
                        className={`tabular-nums py-3 text-right font-semibold ${
                          tx.direction === 'RECEIVED' ? 'text-emerald-700' : 'text-slate-900'
                        }`}
                      >
                        {tx.direction === 'RECEIVED' ? '+' : '−'}
                        {formatCurrency(tx.amount, tx.currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
