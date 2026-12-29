import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNetwork } from '../context/NetworkContext';
import { useNotifications } from '../context/NotificationContext';
import { paymentService } from '../services/paymentService';
import { StatusBadge } from '../components/common/StatusBadge';
import { TransactionReceiptModal } from '../components/transactions/TransactionReceiptModal';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import { validatePaymentForm } from '../utils/validators';

export function OfflinePayments() {
  const { user } = useAuth();
  const { isOnline, browserOnline, simulatedOffline, toggleSimulatedOffline, refreshQueueCount } =
    useNetwork();
  const { notify } = useNotifications();

  const [queueItems, setQueueItems] = useState([]);
  const [syncHistory, setSyncHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState({
    receiver: '',
    receiverName: '',
    amount: '',
    note: '',
  });
  const [errors, setErrors] = useState({});
  const [queuing, setQueuing] = useState(false);

  const [syncing, setSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState(null);
  const [simulateSyncFailure, setSimulateSyncFailure] = useState(false);
  const [selectedTxn, setSelectedTxn] = useState(null);

  const loadOfflineData = useCallback(async () => {
    setLoading(true);
    try {
      const [items, history] = await Promise.all([
        paymentService.listOfflineQueue(user?.id),
        paymentService.listSyncHistory(),
      ]);
      setQueueItems(items);
      setSyncHistory(history);
      await refreshQueueCount();
    } finally {
      setLoading(false);
    }
  }, [user?.id, refreshQueueCount]);

  useEffect(() => {
    loadOfflineData();
  }, [loadOfflineData]);

  const pendingItems = useMemo(
    () => queueItems.filter((item) => item.syncState === 'LOCAL_QUEUED' || item.syncState === 'FAILED_SYNC' || item.syncState === 'SYNCING'),
    [queueItems]
  );

  const syncedItems = useMemo(
    () => queueItems.filter((item) => item.syncState === 'SYNCED'),
    [queueItems]
  );

  const handleQueueOffline = async (e) => {
    e.preventDefault();
    const validationErrors = validatePaymentForm(form, 5000);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setQueuing(true);
    try {
      const record = await paymentService.queueOfflinePayment({
        sender: user,
        receiver: form.receiver,
        receiverName: form.receiverName || form.receiver,
        amount: form.amount,
        note: form.note,
      });
      await loadOfflineData();
      setForm({ receiver: '', receiverName: '', amount: '', note: '' });
      notify({
        title: 'Queued in IndexedDB (PENDING)',
        message: `${record.clientTxnId} saved locally with SHA-256 integrity digest.`,
        type: 'warning',
      });
    } catch (err) {
      notify({
        title: 'Failed to queue payment',
        message: err?.message || 'IndexedDB error.',
        type: 'error',
      });
    } finally {
      setQueuing(false);
    }
  };

  const handleSynchronize = async () => {
    if (!isOnline) {
      notify({
        title: 'Cannot synchronize while offline',
        message: 'Restore connectivity (or turn off Simulated Offline) before syncing.',
        type: 'error',
      });
      return;
    }
    if (pendingItems.length === 0) {
      notify({
        title: 'Nothing to sync',
        message: 'There are no pending offline transactions in IndexedDB.',
        type: 'info',
      });
      return;
    }

    setSyncing(true);
    setSyncProgress({ current: 0, total: pendingItems.length, currentTxnId: '' });

    try {
      const summary = await paymentService.synchronizePendingPayments({
        isOnline,
        userId: user?.id,
        simulateFailure: simulateSyncFailure,
        onProgress: (progress) => setSyncProgress(progress),
      });

      await loadOfflineData();
      notify({
        title: 'Synchronization Complete',
        message: `Processed ${summary.total}: ${summary.succeeded} succeeded, ${summary.failed} failed/errored.`,
        type: summary.failed > 0 ? 'warning' : 'success',
      });
    } catch (err) {
      notify({
        title: 'Synchronization Aborted',
        message: err?.message || 'Unable to synchronize pending transactions.',
        type: 'error',
      });
    } finally {
      setSyncing(false);
      setTimeout(() => setSyncProgress(null), 1500);
    }
  };

  const handleClearSynced = async () => {
    const removed = await paymentService.clearSyncedHistory();
    await loadOfflineData();
    notify({
      title: 'Queue cleaned',
      message: `Cleared ${removed} already-synced item(s) from local IndexedDB queue.`,
      type: 'info',
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
      {/* Connectivity & Sync Control Header */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Offline Connectivity & Synchronization Engine</h2>
            <p className="card-subtitle">
              Persistent IndexedDB queue with Web Crypto digests & idempotent backend sync simulation
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <span className={`badge ${isOnline ? 'badge-success' : 'badge-warning'}`}>
              {isOnline ? <Wifi size={14} /> : <WifiOff size={14} />}
              {!browserOnline
                ? 'Navigator Offline'
                : simulatedOffline
                  ? 'Simulated Offline'
                  : 'Connected (Online)'}
            </span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={toggleSimulatedOffline}>
              {simulatedOffline ? 'Go Online (Stop Sim)' : 'Simulate Offline'}
            </button>
          </div>
        </div>

        <div className="alert alert-info" style={{ marginBottom: '16px' }}>
          <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div style={{ fontSize: '0.84rem' }}>
            <strong>Honest Settlement Guarantee:</strong> Offline transactions remain{' '}
            <strong>PENDING</strong> in IndexedDB until the backend verifies their payload digest
            and idempotency key. Local storage never stores passwords, PINs, or auth tokens.
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '14px',
            padding: '14px 16px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--color-bg-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
              <Database size={17} style={{ color: 'var(--color-primary)' }} />
              <span>Pending Queue: {pendingItems.length}</span>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '0.84rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={simulateSyncFailure}
                onChange={(e) => setSimulateSyncFailure(e.target.checked)}
              />
              <span>Simulate server sync failure (test retry)</span>
            </label>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {syncedItems.length > 0 && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleClearSynced}>
                <Trash2 size={14} /> Clear Synced ({syncedItems.length})
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSynchronize}
              disabled={syncing || pendingItems.length === 0 || !isOnline}
            >
              <RefreshCw size={16} />
              {syncing
                ? 'Synchronizing...'
                : pendingItems.some((i) => i.syncState === 'FAILED_SYNC')
                  ? `Retry Synchronization (${pendingItems.length})`
                  : `Synchronize Now (${pendingItems.length})`}
            </button>
          </div>
        </div>

        {syncProgress && (
          <div style={{ marginTop: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '6px' }}>
              <span>
                Syncing <span className="mono">{syncProgress.currentTxnId || '...'}</span>
              </span>
              <span className="tabular">
                {syncProgress.current} / {syncProgress.total}
              </span>
            </div>
            <div
              style={{
                height: '8px',
                borderRadius: 'var(--radius-full)',
                background: 'var(--color-border)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${syncProgress.total ? (syncProgress.current / syncProgress.total) * 100 : 0}%`,
                  background: 'var(--color-primary)',
                  transition: 'width 200ms ease',
                }}
              />
            </div>
          </div>
        )}
      </section>

      <div className="grid-asymmetric">
        {/* Pending Synchronization Queue */}
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Locally Queued Transactions (IndexedDB)</h2>
              <p className="card-subtitle">
                Distinct from backend-confirmed transactions until synced
              </p>
            </div>
          </div>

          {loading ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
              Reading IndexedDB queue...
            </div>
          ) : queueItems.length === 0 ? (
            <div style={{ padding: '28px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
              No locally queued offline payments yet. Queue a simulated offline payment on the right.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {queueItems.map((item) => (
                <div
                  key={item.clientTxnId}
                  onClick={() => setSelectedTxn({ ...item, id: item.clientTxnId, isLocalOnly: item.syncState !== 'SYNCED' })}
                  style={{
                    padding: '14px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-bg-subtle)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                    <div>
                      <div style={{ fontWeight: 700 }}>{item.receiverName || item.receiver}</div>
                      <div className="mono" style={{ fontSize: '0.77rem', color: 'var(--color-text-muted)' }}>
                        {item.clientTxnId} · Idemp: {item.idempotencyKey.slice(0, 12)}...
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div className="tabular" style={{ fontWeight: 700, fontSize: '1.02rem' }}>
                        {formatCurrency(item.amount)}
                      </div>
                      <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', marginTop: '4px' }}>
                        <StatusBadge status={item.status} />
                        <span
                          className={`badge ${
                            item.syncState === 'SYNCED'
                              ? 'badge-success'
                              : item.syncState === 'FAILED_SYNC'
                                ? 'badge-danger'
                                : 'badge-info'
                          }`}
                        >
                          {item.syncState}
                        </span>
                      </div>
                    </div>
                  </div>

                  {item.lastSyncError && (
                    <div style={{ fontSize: '0.79rem', color: 'var(--color-danger)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <AlertTriangle size={14} /> {item.lastSyncError} (Attempts: {item.syncAttempts || 0})
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Quick Offline Initiation Simulation */}
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Simulate Offline Payment</h2>
              <p className="card-subtitle">Queue a payment directly into IndexedDB</p>
            </div>
          </div>

          <form onSubmit={handleQueueOffline} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '13px' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="off-receiver">Receiver Phone or Handle</label>
              <input
                id="off-receiver"
                type="text"
                className={`input ${errors.receiver ? 'input-error' : ''}`}
                placeholder="9820112233"
                value={form.receiver}
                onChange={(e) => {
                  setForm((p) => ({ ...p, receiver: e.target.value }));
                  setErrors((p) => ({ ...p, receiver: undefined }));
                }}
              />
              {errors.receiver && <span className="field-error">{errors.receiver}</span>}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="off-name">Recipient Name (Optional)</label>
              <input
                id="off-name"
                type="text"
                className="input"
                placeholder="e.g. Corner Chai Stall"
                value={form.receiverName}
                onChange={(e) => setForm((p) => ({ ...p, receiverName: e.target.value }))}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="off-amount">Amount (Max ₹5,000 offline)</label>
              <input
                id="off-amount"
                type="number"
                min="1"
                step="0.01"
                className={`input tabular ${errors.amount ? 'input-error' : ''}`}
                placeholder="250.00"
                value={form.amount}
                onChange={(e) => {
                  setForm((p) => ({ ...p, amount: e.target.value }));
                  setErrors((p) => ({ ...p, amount: undefined }));
                }}
              />
              {errors.amount && <span className="field-error">{errors.amount}</span>}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="off-note">Note</label>
              <input
                id="off-note"
                type="text"
                className="input"
                placeholder="Offline transit / merchant demo"
                value={form.note}
                onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))}
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={queuing}>
              <Send size={15} />
              {queuing ? 'Saving to IndexedDB...' : 'Queue Offline Payment (PENDING)'}
            </button>
          </form>
        </section>
      </div>

      {/* Sync Audit History */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Synchronization History ({syncHistory.length})</h2>
            <p className="card-subtitle">Audit log of backend reconciliation attempts & idempotency checks</p>
          </div>
        </div>

        {syncHistory.length === 0 ? (
          <div style={{ padding: '24px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
            No synchronization attempts recorded yet.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Sync Time</th>
                  <th>Client Txn ID</th>
                  <th>Server Txn ID</th>
                  <th>Amount</th>
                  <th>Outcome</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {syncHistory.map((entry) => (
                  <tr key={entry.syncEventId}>
                    <td style={{ fontSize: '0.82rem' }}>{formatDateTime(entry.syncedAt)}</td>
                    <td className="mono" style={{ fontSize: '0.8rem' }}>{entry.clientTxnId}</td>
                    <td className="mono" style={{ fontSize: '0.8rem' }}>{entry.serverTxnId || '—'}</td>
                    <td className="tabular" style={{ fontWeight: 600 }}>{formatCurrency(entry.amount)}</td>
                    <td>
                      {entry.outcome === 'SUCCESS' ? (
                        <span className="badge badge-success">
                          <CheckCircle2 size={12} /> SUCCESS
                        </span>
                      ) : entry.outcome === 'SYNC_ERROR' ? (
                        <span className="badge badge-danger">SYNC_ERROR</span>
                      ) : (
                        <StatusBadge status={entry.outcome} />
                      )}
                    </td>
                    <td style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                      {entry.message}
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
