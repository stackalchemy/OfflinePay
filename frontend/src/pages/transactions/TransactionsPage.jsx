import { useMemo, useState } from 'react';
import { ArrowLeftRight, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { useWallet } from '../../context/WalletContext';
import { useNotification } from '../../context/NotificationContext';
import {
  formatCurrency,
  formatDateTime,
  PAYMENT_STATUS_META,
  truncateId,
} from '../../utils/formatters';
import { Card, CardHeader } from '../../components/common/Card';
import { Badge, DemoBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { EmptyState } from '../../components/common/EmptyState';
import { PacketInspector } from '../../components/payment/PacketInspector';

export function TransactionsPage() {
  const { isDemoMode } = useAuth();
  const { isOnline } = useNetwork();
  const {
    allTransactions,
    pendingIncomingCount,
    pendingOutgoingCount,
    paymentHistoryLoading,
    paymentHistoryError,
    refreshPaymentHistory,
    triggerManualSync,
  } = useWallet();
  const { notify } = useNotification();

  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [selectedTx, setSelectedTx] = useState(null);
  const [syncing, setSyncing] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allTransactions.filter((tx) => {
      const matchesFilter = filter === 'ALL' ? true : tx.status === filter;
      const matchesSearch =
        !q ||
        String(tx.paymentId || '').toLowerCase().includes(q) ||
        String(tx.receiverAccountNumber || '').toLowerCase().includes(q) ||
        String(tx.senderDeviceIdentifier || '').toLowerCase().includes(q) ||
        String(tx.receiverLabel || '').toLowerCase().includes(q);
      return matchesFilter && matchesSearch;
    });
  }, [allTransactions, filter, search]);

  const counts = useMemo(
    () => ({
      ALL: allTransactions.length,
      PENDING: allTransactions.filter((t) => t.status === 'PENDING').length,
      SETTLED: allTransactions.filter((t) => t.status === 'SETTLED').length,
      REJECTED: allTransactions.filter((t) => t.status === 'REJECTED').length,
    }),
    [allTransactions]
  );

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      const result = await triggerManualSync();
      if (result.settled > 0 && result.failed === 0 && !result.rejected) {
        notify({
          title: isDemoMode ? 'Synced (Demo Simulation)' : 'Synchronization complete',
          message: `${result.settled} pending payment(s) confirmed settled (SUCCESS).`,
          tone: 'success',
        });
      } else if (result.rejected > 0 || result.failed > 0) {
        const parts = [];
        if (result.settled > 0) parts.push(`${result.settled} settled`);
        if (result.rejected > 0) parts.push(`${result.rejected} rejected (retained locally)`);
        if (result.failed > 0) parts.push(`${result.failed} stayed PENDING`);
        notify({
          title: 'Synchronization completed with issues',
          message: `${parts.join(', ')}. ${result.lastError || ''}`,
          tone: 'warning',
        });
      } else {
        notify({ title: 'Nothing to sync', message: result.message || 'No pending items.', tone: 'info' });
      }
    } catch (err) {
      notify({ title: 'Sync blocked', message: err?.message || 'Unable to synchronize.', tone: 'danger' });
    } finally {
      setSyncing(false);
    }
  };

  const renderSyncBadge = (tx) => {
    if (tx.status === 'SETTLED') {
      return <Badge tone="success">Settled</Badge>;
    }
    if (tx.status === 'REJECTED') {
      return <Badge tone="danger">Not Synced</Badge>;
    }
    if (tx.direction === 'SENT') {
      return <Badge tone="neutral">Await Receiver Sync</Badge>;
    }
    return <Badge tone="warning">Pending Sync</Badge>;
  };

  return (
    <div className="space-y-6">
      {/* Status Distinction Guide */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Locally Verified', desc: 'ECDSA P-256 signature valid on device', tone: 'info' },
          { label: 'Pending Sync', desc: 'Saved in IndexedDB, awaiting backend', tone: 'warning' },
          { label: 'Successfully Settled', desc: 'Confirmed settlement record', tone: 'success' },
          { label: 'Rejected', desc: 'Invalid, expired, or declined', tone: 'danger' },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
            <Badge tone={item.tone} dot>
              {item.label}
            </Badge>
            <p className="mt-1.5 text-[11px] text-slate-500">{item.desc}</p>
          </div>
        ))}
      </div>

      <Card>
        <CardHeader
          title="Offline & Settled Transactions"
          subtitle="Pending payments persist across refreshes and are NEVER auto-settled on reconnect"
          action={
            <div className="flex flex-wrap items-center gap-2">
              {isDemoMode ? (
                <DemoBadge />
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={RefreshCw}
                  loading={paymentHistoryLoading}
                  disabled={!isOnline}
                  onClick={async () => {
                    const res = await refreshPaymentHistory();
                    if (res?.reconciliation?.reconciled > 0) {
                      notify({
                        title: 'Outgoing payments reconciled',
                        message: `${res.reconciliation.reconciled} sent payment(s) confirmed SETTLED by the backend.`,
                        tone: 'success',
                      });
                    }
                  }}
                >
                  Reconcile
                </Button>
              )}
              <Button
                size="sm"
                icon={RefreshCw}
                loading={syncing}
                disabled={!isOnline || pendingIncomingCount === 0}
                onClick={handleManualSync}
              >
                Sync Incoming ({pendingIncomingCount})
              </Button>
            </div>
          }
        />

        {!isDemoMode && paymentHistoryError && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
            {paymentHistoryError}
          </div>
        )}

        {/* Direction Summary & Sender-Side Sync Notice */}
        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
          <Badge tone="warning" dot>
            Incoming Pending: {pendingIncomingCount}
          </Badge>
          <Badge tone="neutral" dot>
            Outgoing Pending: {pendingOutgoingCount}
          </Badge>
        </div>

        {pendingOutgoingCount > 0 && (
          <div className="mb-4 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-xs text-indigo-900">
            <strong>Sender-side sync unavailable:</strong> {pendingOutgoingCount} outgoing{' '}
            <strong>SENT</strong> packet{pendingOutgoingCount === 1 ? '' : 's'} remain safely stored locally. Because{' '}
            <code className="font-mono">POST /offline-payments/sync</code> requires the authenticated receiver account, outgoing packets must be synchronized by the receiver.
          </div>
        )}

        {/* Filter & Search Bar */}
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'ALL', label: 'All' },
              { id: 'PENDING', label: 'Pending' },
              { id: 'SETTLED', label: 'Settled' },
              { id: 'REJECTED', label: 'Rejected' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  filter === tab.id
                    ? 'border-navy-900 bg-navy-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {tab.label} <span className="ml-1 opacity-75">{counts[tab.id]}</span>
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, account, device..."
              className="w-full rounded-lg border border-slate-300 py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={ArrowLeftRight}
            title="No matching transactions"
            description="Adjust your search or status filter, or create/scan an offline payment."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium tracking-wider text-slate-500 uppercase">
                  <th className="py-2.5 pr-4">Payment ID</th>
                  <th className="py-2.5 pr-4">Sender</th>
                  <th className="py-2.5 pr-4">Receiver</th>
                  <th className="py-2.5 pr-4 text-right">Amount</th>
                  <th className="py-2.5 pr-4">Timestamp</th>
                  <th className="py-2.5 pr-4">Tx Status</th>
                  <th className="py-2.5">Sync Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((tx) => {
                  const statusMeta = PAYMENT_STATUS_META[tx.status] || PAYMENT_STATUS_META.PENDING;
                  return (
                    <tr
                      key={tx.paymentId}
                      onClick={() => setSelectedTx(tx)}
                      className="cursor-pointer transition-colors hover:bg-slate-50"
                    >
                      <td className="py-3 pr-4 font-mono text-slate-700" title={tx.paymentId}>
                        {truncateId(tx.paymentId, 8, 5)}
                      </td>
                      <td className="py-3 pr-4 font-mono text-[11px] text-slate-600">
                        {truncateId(tx.senderDeviceIdentifier || tx.senderAccount, 10, 5)}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="font-medium text-slate-900">
                          {tx.receiverLabel || tx.receiverAccountNumber || '—'}
                        </div>
                        {tx.receiverLabel && (
                          <div className="font-mono text-[11px] text-slate-400">
                            {tx.receiverAccountNumber}
                          </div>
                        )}
                      </td>
                      <td className="tabular-nums py-3 pr-4 text-right font-semibold text-slate-900">
                        {formatCurrency(tx.amount, tx.currency)}
                      </td>
                      <td className="py-3 pr-4 text-slate-500">
                        {formatDateTime(tx.receivedAt || tx.createdAt)}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge tone={statusMeta.tone} dot>
                          {tx.status === 'PENDING' && tx.verificationStatus === 'LOCALLY_VERIFIED'
                            ? 'Locally Verified'
                            : statusMeta.label}
                        </Badge>
                      </td>
                      <td className="py-3">{renderSyncBadge(tx)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Transaction Detail Modal */}
      <Modal
        open={Boolean(selectedTx)}
        onClose={() => setSelectedTx(null)}
        title="Transaction Details"
        subtitle={selectedTx?.paymentId}
        size="lg"
      >
        {selectedTx && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <div className="text-xs text-slate-500">Amount</div>
                <div className="tabular-nums text-2xl font-semibold text-slate-900">
                  {formatCurrency(selectedTx.amount, selectedTx.currency)}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={(PAYMENT_STATUS_META[selectedTx.status] || PAYMENT_STATUS_META.PENDING).tone} dot>
                  {selectedTx.status}
                </Badge>
                {selectedTx.verificationStatus === 'LOCALLY_VERIFIED' && (
                  <Badge tone="info">
                    <ShieldCheck className="h-3 w-3" /> Locally Verified
                  </Badge>
                )}
              </div>
            </div>

            <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-4 py-1 text-xs">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500">Direction</dt>
                <dd className="font-medium text-slate-900">{selectedTx.direction || 'RECEIVED'}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500">Sender Device</dt>
                <dd className="font-mono text-slate-800">{selectedTx.senderDeviceIdentifier || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500">Receiver Account</dt>
                <dd className="font-mono text-slate-800">{selectedTx.receiverAccountNumber || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500">Authorization ID</dt>
                <dd className="font-mono text-slate-800">{selectedTx.authorizationId || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500">Created At</dt>
                <dd className="text-slate-800">{formatDateTime(selectedTx.createdAt)}</dd>
              </div>
              {selectedTx.transactionReference && (
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-slate-500">Transaction Reference</dt>
                  <dd className="font-mono text-slate-800">{selectedTx.transactionReference}</dd>
                </div>
              )}
              {selectedTx.lastSyncError && selectedTx.status === 'PENDING' && (
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-slate-500">Last Sync Error</dt>
                  <dd className="text-amber-800">{selectedTx.lastSyncError}</dd>
                </div>
              )}
              {selectedTx.settledAt && (
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-slate-500">Settled At</dt>
                  <dd className="text-emerald-700">{formatDateTime(selectedTx.settledAt)}</dd>
                </div>
              )}
              {selectedTx.rejectionReason && (
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-slate-500">Rejection Reason</dt>
                  <dd className="text-rose-700">{selectedTx.rejectionReason}</dd>
                </div>
              )}
            </dl>

            <PacketInspector packet={selectedTx} title="Inspect Signed Packet" />
          </div>
        )}
      </Modal>
    </div>
  );
}
