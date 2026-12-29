import { CheckCircle2, Clock, Copy, Printer, XCircle } from 'lucide-react';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import { useNotifications } from '../../context/NotificationContext';

export function TransactionReceiptModal({ transaction, open, onClose }) {
  const { notify } = useNotifications();

  if (!transaction) return null;

  const isLocalQueued =
    transaction.isLocalOnly || transaction.syncState === 'LOCAL_QUEUED' || transaction.syncState === 'FAILED_SYNC';

  const statusIcon =
    transaction.status === 'SUCCESS' ? (
      <CheckCircle2 size={34} style={{ color: 'var(--color-success)' }} />
    ) : transaction.status === 'FAILED' ? (
      <XCircle size={34} style={{ color: 'var(--color-danger)' }} />
    ) : (
      <Clock size={34} style={{ color: 'var(--color-warning)' }} />
    );

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(transaction.id || transaction.clientTxnId);
      notify({ title: 'Copied', message: 'Transaction reference copied to clipboard.', type: 'success' });
    } catch {
      notify({ title: 'Copy failed', message: 'Clipboard access was denied.', type: 'warning' });
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Transaction Receipt"
      subtitle={
        isLocalQueued
          ? 'Locally Queued (IndexedDB) — Pending Backend Verification'
          : 'Simulated Settlement Record'
      }
      maxWidth="520px"
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          padding: '16px',
          borderRadius: 'var(--radius-lg)',
          background: 'var(--color-bg-subtle)',
          marginBottom: '18px',
          gap: '8px',
        }}
      >
        {statusIcon}
        <div className="tabular" style={{ fontSize: '1.75rem', fontWeight: 700 }}>
          {formatCurrency(transaction.amount)}
        </div>
        <StatusBadge status={transaction.status} />
        <div style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
          {isLocalQueued
            ? 'Queued locally offline. Not settled until verified by backend.'
            : transaction.failureReason || 'Processed in OfflinePay simulation ledger.'}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.88rem' }}>
        <ReceiptRow label="Transaction ID" value={transaction.id || transaction.clientTxnId} mono />
        {transaction.serverTxnId && (
          <ReceiptRow label="Server Settlement ID" value={transaction.serverTxnId} mono />
        )}
        <ReceiptRow label="Idempotency Key" value={transaction.idempotencyKey || '—'} mono />
        <ReceiptRow label="Recipient" value={transaction.receiverName || transaction.receiver} />
        <ReceiptRow
          label="Recipient Handle / Phone"
          value={transaction.receiverHandle || transaction.receiver}
          mono
        />
        <ReceiptRow label="Channel" value={transaction.channel || 'ONLINE'} />
        <ReceiptRow label="Type" value={transaction.type || 'DEBIT'} />
        <ReceiptRow label="Created At" value={formatDateTime(transaction.createdAt)} />
        {transaction.settledAt && (
          <ReceiptRow label="Verified / Settled At" value={formatDateTime(transaction.settledAt)} />
        )}
        <ReceiptRow label="Payment Note" value={transaction.note || '—'} />
        {transaction.payloadDigest && (
          <ReceiptRow label="SHA-256 Digest" value={transaction.payloadDigest} mono />
        )}
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: '10px',
          marginTop: '22px',
          paddingTop: '16px',
          borderTop: '1px solid var(--color-border)',
        }}
      >
        <button type="button" className="btn btn-secondary btn-sm" onClick={copyId}>
          <Copy size={15} /> Copy Reference
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
          <Printer size={15} /> Print
        </button>
        <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
          Done
        </button>
      </div>
    </Modal>
  );
}

function ReceiptRow({ label, value, mono = false }) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        gap: '14px',
        paddingBottom: '8px',
        borderBottom: '1px dashed var(--color-border)',
      }}
    >
      <span style={{ color: 'var(--color-text-muted)', flexShrink: 0 }}>{label}</span>
      <span
        className={mono ? 'mono' : ''}
        style={{
          fontWeight: 500,
          textAlign: 'right',
          wordBreak: 'break-all',
          fontSize: mono ? '0.8rem' : '0.88rem',
        }}
      >
        {value}
      </span>
    </div>
  );
}
