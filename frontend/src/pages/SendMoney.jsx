import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AlertTriangle, ArrowUpRight, CheckCircle2, FileText, IndianRupee, ShieldCheck, User, Wifi, WifiOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNetwork } from '../context/NetworkContext';
import { useNotifications } from '../context/NotificationContext';
import { paymentService } from '../services/paymentService';
import { transactionService } from '../services/transactionService';
import { Modal } from '../components/common/Modal';
import { TransactionReceiptModal } from '../components/transactions/TransactionReceiptModal';
import { formatCurrency, getUpiHandle } from '../utils/formatters';
import { validatePaymentForm } from '../utils/validators';

const QUICK_AMOUNTS = [100, 250, 500, 1000, 2500];

export function SendMoney() {
  const { user } = useAuth();
  const { isOnline, refreshQueueCount } = useNetwork();
  const { notify } = useNotifications();
  const location = useLocation();

  const [form, setForm] = useState({
    receiver: '',
    receiverName: '',
    amount: '',
    note: '',
  });
  const [walletBalance, setWalletBalance] = useState(null);
  const [errors, setErrors] = useState({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [receiptTxn, setReceiptTxn] = useState(null);

  useEffect(() => {
    const prefill = location.state?.prefill;
    if (prefill) {
      setForm({
        receiver: prefill.receiver || '',
        receiverName: prefill.receiverName || '',
        amount: prefill.amount ? String(prefill.amount) : '',
        note: prefill.note || '',
      });
    }
  }, [location.state]);

  useEffect(() => {
    transactionService.getWalletSummary().then((w) => setWalletBalance(w.balance));
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const handleReview = (e) => {
    e.preventDefault();
    const maxAllowed = isOnline ? 100000 : 5000;
    const validationErrors = validatePaymentForm(form, maxAllowed);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmPayment = async () => {
    setSubmitting(true);
    try {
      if (isOnline) {
        const txn = await paymentService.sendOnlinePayment({
          sender: user,
          receiver: form.receiver.trim(),
          receiverName: form.receiverName.trim() || form.receiver.trim(),
          amount: form.amount,
          note: form.note.trim(),
        });
        setConfirmOpen(false);
        setReceiptTxn(txn);

        const updatedWallet = await transactionService.getWalletSummary();
        setWalletBalance(updatedWallet.balance);

        if (txn.status === 'SUCCESS') {
          notify({
            title: 'Simulated payment completed',
            message: `${formatCurrency(txn.amount)} sent to ${txn.receiverName}.`,
            type: 'success',
          });
          setForm({ receiver: '', receiverName: '', amount: '', note: '' });
        } else {
          notify({
            title: 'Payment failed',
            message: txn.failureReason || 'Simulated payment could not be completed.',
            type: 'error',
          });
        }
      } else {
        const queued = await paymentService.queueOfflinePayment({
          sender: user,
          receiver: form.receiver.trim(),
          receiverName: form.receiverName.trim() || form.receiver.trim(),
          amount: form.amount,
          note: form.note.trim(),
        });
        await refreshQueueCount();
        setConfirmOpen(false);
        setReceiptTxn({ ...queued, id: queued.clientTxnId, isLocalOnly: true });
        notify({
          title: 'Payment queued offline (PENDING)',
          message: 'Saved in IndexedDB. It will remain PENDING until synced and verified by the backend.',
          type: 'warning',
        });
        setForm({ receiver: '', receiverName: '', amount: '', note: '' });
      }
    } catch (err) {
      notify({
        title: 'Payment error',
        message: err?.message || 'Unable to process payment request.',
        type: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid-asymmetric">
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Initiate Payment</h2>
            <p className="card-subtitle">
              Send via simulated online settlement or queue locally when offline
            </p>
          </div>
          <span className={`badge ${isOnline ? 'badge-success' : 'badge-warning'}`}>
            {isOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
            {isOnline ? 'Online Mode' : 'Offline Queue Mode'}
          </span>
        </div>

        <div className={`alert ${isOnline ? 'alert-info' : 'alert-warning'}`} style={{ marginBottom: '18px' }}>
          {isOnline ? <ShieldCheck size={18} /> : <AlertTriangle size={18} />}
          <div style={{ fontSize: '0.84rem' }}>
            {isOnline ? (
              <>
                <strong>Online Simulation Active:</strong> Payment executes against the isolated
                mock ledger. Simulated wallet balance:{' '}
                <strong className="tabular">
                  {walletBalance !== null ? formatCurrency(walletBalance) : '...'}
                </strong>
                .
              </>
            ) : (
              <>
                <strong>Offline Mode Active:</strong> This payment will be cryptographically hashed
                and queued in <strong>IndexedDB</strong> with status <strong>PENDING</strong>. It is{' '}
                <strong>not settled</strong> until synchronized and verified online. (Offline limit:
                ₹5,000.00)
              </>
            )}
          </div>
        </div>

        <form onSubmit={handleReview} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="form-group">
            <label className="form-label" htmlFor="send-receiver">
              Receiver Phone Number or OfflinePay Handle
            </label>
            <div className="input-wrap">
              <span className="input-icon-left"><User size={16} /></span>
              <input
                id="send-receiver"
                name="receiver"
                type="text"
                placeholder="9820112233 or priya@offlinepay"
                value={form.receiver}
                onChange={handleChange}
                className={`input input-with-icon ${errors.receiver ? 'input-error' : ''}`}
              />
            </div>
            {errors.receiver && <span className="field-error">{errors.receiver}</span>}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="send-receiverName">
              Recipient Name (Optional)
            </label>
            <input
              id="send-receiverName"
              name="receiverName"
              type="text"
              placeholder="e.g. Priya Nair"
              value={form.receiverName}
              onChange={handleChange}
              className="input"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="send-amount">
              Amount (INR)
            </label>
            <div className="input-wrap">
              <span className="input-icon-left"><IndianRupee size={16} /></span>
              <input
                id="send-amount"
                name="amount"
                type="number"
                step="0.01"
                min="1"
                placeholder="0.00"
                value={form.amount}
                onChange={handleChange}
                className={`input input-with-icon tabular ${errors.amount ? 'input-error' : ''}`}
              />
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '4px' }}>
              {QUICK_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setForm((p) => ({ ...p, amount: String(amt) }));
                    setErrors((p) => ({ ...p, amount: undefined }));
                  }}
                >
                  +₹{amt}
                </button>
              ))}
            </div>
            {errors.amount && <span className="field-error">{errors.amount}</span>}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="send-note">
              Payment Note (Optional)
            </label>
            <div className="input-wrap">
              <span className="input-icon-left"><FileText size={16} /></span>
              <input
                id="send-note"
                name="note"
                type="text"
                maxLength={120}
                placeholder="Lunch, groceries, split bill..."
                value={form.note}
                onChange={handleChange}
                className={`input input-with-icon ${errors.note ? 'input-error' : ''}`}
              />
            </div>
            {errors.note && <span className="field-error">{errors.note}</span>}
          </div>

          <button type="submit" className="btn btn-primary btn-lg">
            <ArrowUpRight size={18} />
            {isOnline ? 'Review & Confirm Payment' : 'Review & Queue Offline Payment'}
          </button>
        </form>
      </section>

      <aside style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div className="card">
          <h3 className="card-title" style={{ marginBottom: '12px' }}>Execution Summary</h3>
          <div style={{ display: 'grid', gap: '10px', fontSize: '0.86rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--color-text-muted)' }}>Sender Handle</span>
              <span className="mono">{getUpiHandle(user?.phoneNumber || user?.email)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--color-text-muted)' }}>Execution Path</span>
              <span style={{ fontWeight: 600 }}>
                {isOnline ? 'Online Mock API' : 'IndexedDB Offline Queue'}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--color-text-muted)' }}>Expected Initial Status</span>
              <span className={`badge ${isOnline ? 'badge-info' : 'badge-warning'}`}>
                {isOnline ? 'SETTLED / VERIFIED' : 'PENDING (LOCAL)'}
              </span>
            </div>
          </div>
        </div>

        <div className="card">
          <h3 className="card-title" style={{ marginBottom: '10px' }}>Safety & Idempotency</h3>
          <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.84rem', color: 'var(--color-text-secondary)', display: 'grid', gap: '8px' }}>
            <li>Every payment generates a unique UUID idempotency key via Web Crypto.</li>
            <li>Offline payments include a SHA-256 payload digest verified before synchronization.</li>
            <li>No raw passwords or auth tokens are ever saved to IndexedDB.</li>
          </ul>
        </div>
      </aside>

      <Modal
        open={confirmOpen}
        onClose={() => !submitting && setConfirmOpen(false)}
        title={isOnline ? 'Confirm Payment' : 'Confirm Offline Queue'}
        subtitle={
          isOnline
            ? 'Verify recipient and amount before simulated settlement'
            : 'Payment will be stored locally as PENDING until you sync online'
        }
      >
        <div style={{ display: 'grid', gap: '12px', fontSize: '0.9rem', marginBottom: '20px' }}>
          <div
            style={{
              padding: '16px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--color-bg-subtle)',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>Amount</div>
            <div className="tabular" style={{ fontSize: '1.85rem', fontWeight: 700 }}>
              {formatCurrency(form.amount)}
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--color-text-muted)' }}>Recipient</span>
            <span style={{ fontWeight: 600 }}>{form.receiverName || form.receiver}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--color-text-muted)' }}>Identifier</span>
            <span className="mono">{form.receiver}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--color-text-muted)' }}>Note</span>
            <span>{form.note || '—'}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--color-text-muted)' }}>Mode</span>
            <span style={{ fontWeight: 600 }}>
              {isOnline ? 'Online Simulation' : 'Offline IndexedDB Queue (PENDING)'}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setConfirmOpen(false)}
            disabled={submitting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleConfirmPayment}
            disabled={submitting}
          >
            <CheckCircle2 size={16} />
            {submitting
              ? 'Processing...'
              : isOnline
                ? 'Confirm & Pay'
                : 'Queue Offline (PENDING)'}
          </button>
        </div>
      </Modal>

      <TransactionReceiptModal
        transaction={receiptTxn}
        open={Boolean(receiptTxn)}
        onClose={() => setReceiptTxn(null)}
      />
    </div>
  );
}
