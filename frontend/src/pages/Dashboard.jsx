import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  QrCode,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  Wallet,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNetwork } from '../context/NetworkContext';
import { transactionService } from '../services/transactionService';
import { StatusBadge } from '../components/common/StatusBadge';
import { TransactionReceiptModal } from '../components/transactions/TransactionReceiptModal';
import { formatCurrency, formatDateTime, getUpiHandle } from '../utils/formatters';

export function Dashboard() {
  const { user } = useAuth();
  const { isOnline, pendingQueueCount, refreshQueueCount } = useNetwork();

  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTxn, setSelectedTxn] = useState(null);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const [walletData, txnsData] = await Promise.all([
        transactionService.getWalletSummary(),
        transactionService.getAllTransactions(user?.id),
      ]);
      setWallet(walletData);
      setTransactions(txnsData);
      await refreshQueueCount();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [user?.id]);

  const stats = useMemo(() => {
    const total = transactions.length;
    const success = transactions.filter((t) => t.status === 'SUCCESS').length;
    const pending = transactions.filter((t) => t.status === 'PENDING').length;
    const failed = transactions.filter((t) => t.status === 'FAILED').length;
    return { total, success, pending, failed };
  }, [transactions]);

  const recentTransactions = transactions.slice(0, 6);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
      {/* Welcome + Profile + Wallet Row */}
      <div className="grid-asymmetric">
        <div className="wallet-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
            <div>
              <div style={{ fontSize: '0.82rem', color: '#c7d2fe', fontWeight: 500 }}>
                Welcome back, {user?.fullName || 'User'}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                <Wallet size={20} />
                <span style={{ fontSize: '0.92rem', fontWeight: 600 }}>Simulated Wallet Balance</span>
              </div>
            </div>
            <span
              className="badge"
              style={{
                background: 'rgba(255,255,255,0.14)',
                color: '#fff',
                borderColor: 'rgba(255,255,255,0.22)',
              }}
            >
              Simulated · Educational
            </span>
          </div>

          <div className="tabular" style={{ fontSize: '2.25rem', fontWeight: 700, margin: '18px 0 6px' }}>
            {loading ? 'Loading...' : formatCurrency(wallet?.balance || 0)}
          </div>
          <div style={{ fontSize: '0.82rem', color: '#cbd5e1' }}>
            Offline reserve cap: {formatCurrency(wallet?.offlineReserveLimit || 5000)} ·{' '}
            <span className="mono">{getUpiHandle(user?.phoneNumber || user?.email)}</span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '22px' }}>
            <Link
              to="/send"
              className="btn btn-sm"
              style={{ background: '#ffffff', color: '#0f172a' }}
            >
              <ArrowUpRight size={16} /> Send Money
            </Link>
            <Link
              to="/receive"
              className="btn btn-sm"
              style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
            >
              <ArrowDownLeft size={16} /> Receive Money
            </Link>
            <Link
              to="/scan"
              className="btn btn-sm"
              style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
            >
              <QrCode size={16} /> Scan QR
            </Link>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px' }}>
          <div>
            <div className="card-header" style={{ marginBottom: '10px' }}>
              <div>
                <h2 className="card-title">Account & Connectivity</h2>
                <p className="card-subtitle">Profile and real-time sync readiness</p>
              </div>
              <span className={`badge ${isOnline ? 'badge-success' : 'badge-warning'}`}>
                {isOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
                {isOnline ? 'ONLINE' : 'OFFLINE'}
              </span>
            </div>

            <div style={{ display: 'grid', gap: '8px', fontSize: '0.88rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>Account Holder</span>
                <span style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <UserCheck size={14} style={{ color: 'var(--color-primary)' }} />
                  {user?.fullName}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>Mobile</span>
                <span className="mono">{user?.phoneNumber || '—'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>Email</span>
                <span>{user?.email || '—'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>User Status</span>
                <StatusBadge status={user?.status || 'PENDING'} />
              </div>
            </div>
          </div>

          <div
            className={`alert ${pendingQueueCount > 0 ? 'alert-warning' : 'alert-info'}`}
            style={{ justifyContent: 'space-between', alignItems: 'center' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.83rem' }}>
              <ShieldAlert size={16} />
              <span>
                {pendingQueueCount > 0
                  ? `${pendingQueueCount} local payment(s) awaiting backend sync.`
                  : 'All local offline payments are reconciled.'}
              </span>
            </div>
            <Link to="/offline-payments" className="btn btn-secondary btn-sm">
              Open Queue
            </Link>
          </div>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid-stats">
        <StatCard
          label="Total Transactions"
          value={stats.total}
          icon={Activity}
          tone="var(--color-primary)"
          bg="var(--color-primary-soft)"
        />
        <StatCard
          label="Successful"
          value={stats.success}
          icon={CheckCircle2}
          tone="var(--color-success)"
          bg="var(--color-success-bg)"
        />
        <StatCard
          label="Pending"
          value={stats.pending}
          icon={Clock}
          tone="var(--color-warning)"
          bg="var(--color-warning-bg)"
        />
        <StatCard
          label="Failed"
          value={stats.failed}
          icon={XCircle}
          tone="var(--color-danger)"
          bg="var(--color-danger-bg)"
        />
      </div>

      {/* Recent Transactions Table */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Recent Transactions</h2>
            <p className="card-subtitle">
              Includes simulated ledger entries and locally queued IndexedDB payments
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={loadDashboard} disabled={loading}>
              <RefreshCw size={14} /> Refresh
            </button>
            <Link to="/transactions" className="btn btn-primary btn-sm">
              View All
            </Link>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: '28px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
            Loading transactions...
          </div>
        ) : recentTransactions.length === 0 ? (
          <div style={{ padding: '28px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
            No transactions yet. Try sending a simulated payment.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Transaction ID</th>
                  <th>Counterparty</th>
                  <th>Channel</th>
                  <th>Date & Time</th>
                  <th>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {recentTransactions.map((txn) => (
                  <tr
                    key={txn.id || txn.clientTxnId}
                    onClick={() => setSelectedTxn(txn)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td className="mono" style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                      {txn.id || txn.clientTxnId}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{txn.receiverName || txn.receiver}</div>
                      <div className="mono" style={{ fontSize: '0.77rem', color: 'var(--color-text-muted)' }}>
                        {txn.receiverHandle || txn.receiver}
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-neutral">
                        {txn.isLocalOnly ? 'LOCAL QUEUE' : txn.channel || 'ONLINE'}
                      </span>
                    </td>
                    <td style={{ color: 'var(--color-text-secondary)', fontSize: '0.84rem' }}>
                      {formatDateTime(txn.createdAt)}
                    </td>
                    <td className="tabular" style={{ fontWeight: 700 }}>
                      {txn.type === 'CREDIT' ? '+' : '-'}
                      {formatCurrency(txn.amount)}
                    </td>
                    <td>
                      <StatusBadge status={txn.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <TransactionReceiptModal
        transaction={selectedTxn}
        open={Boolean(selectedTxn)}
        onClose={() => setSelectedTxn(null)}
      />
    </div>
  );
}

function StatCard({ label, value, icon: Icon, tone, bg }) {
  return (
    <div className="card card-interactive" style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
      <div
        style={{
          width: '44px',
          height: '44px',
          borderRadius: '12px',
          background: bg,
          color: tone,
          display: 'grid',
          placeItems: 'center',
          flexShrink: 0,
        }}
      >
        <Icon size={21} />
      </div>
      <div>
        <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', fontWeight: 500 }}>{label}</div>
        <div className="tabular" style={{ fontSize: '1.5rem', fontWeight: 700, lineHeight: 1.2 }}>
          {value}
        </div>
      </div>
    </div>
  );
}
