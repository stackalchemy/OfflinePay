import { useEffect, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Copy, Download, Share2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { buildPaymentQrPayload } from '../utils/qrPayload';
import { formatCurrency, getUpiHandle } from '../utils/formatters';

export function ReceiveMoney() {
  const { user } = useAuth();
  const { notify } = useNotifications();
  const canvasWrapRef = useRef(null);

  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [qrPayload, setQrPayload] = useState('');

  const payeeHandle = getUpiHandle(user?.phoneNumber || user?.email);

  useEffect(() => {
    let active = true;
    const numericAmount = amount && Number(amount) > 0 ? Number(amount) : null;

    buildPaymentQrPayload({
      payeeName: user?.fullName || 'OfflinePay User',
      payeePhone: user?.phoneNumber || '',
      payeeHandle,
      amount: numericAmount,
      note,
    }).then((payload) => {
      if (active) setQrPayload(payload);
    });

    return () => {
      active = false;
    };
  }, [user?.fullName, user?.phoneNumber, payeeHandle, amount, note]);

  const handleDownloadQr = () => {
    const canvas = canvasWrapRef.current?.querySelector('canvas');
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = `offlinepay-qr-${user?.phoneNumber || 'request'}.png`;
    link.click();
    notify({ title: 'QR downloaded', message: 'Saved payment QR PNG image.', type: 'success' });
  };

  const handleShareQr = async () => {
    const canvas = canvasWrapRef.current?.querySelector('canvas');
    const summaryText = `Pay ${user?.fullName} (${payeeHandle})${amount ? ` · ${formatCurrency(amount)}` : ''}`;

    try {
      if (navigator.share && canvas) {
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
        if (blob && navigator.canShare) {
          const file = new File([blob], 'offlinepay-qr.png', { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: 'OfflinePay Payment Request',
              text: summaryText,
              files: [file],
            });
            return;
          }
        }
        await navigator.share({
          title: 'OfflinePay Payment Request',
          text: summaryText,
        });
        return;
      }
      await navigator.clipboard.writeText(qrPayload);
      notify({
        title: 'Share fallback',
        message: 'Web Share not supported here — copied structured QR payload to clipboard.',
        type: 'info',
      });
    } catch (err) {
      if (err?.name !== 'AbortError') {
        notify({ title: 'Share unavailable', message: 'Could not share QR code.', type: 'warning' });
      }
    }
  };

  const handleCopyHandle = async () => {
    try {
      await navigator.clipboard.writeText(payeeHandle);
      notify({ title: 'Handle copied', message: payeeHandle, type: 'success' });
    } catch {
      notify({ title: 'Copy failed', message: 'Clipboard permission denied.', type: 'warning' });
    }
  };

  return (
    <div className="grid-2">
      <section className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '16px' }}>
        <div>
          <h2 className="card-title">Your Payment QR Code</h2>
          <p className="card-subtitle">Versioned OfflinePay v1.0 schema with SHA-256 digest</p>
        </div>

        <div
          ref={canvasWrapRef}
          style={{
            padding: '20px',
            background: '#ffffff',
            borderRadius: 'var(--radius-xl)',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          {qrPayload ? (
            <QRCodeCanvas value={qrPayload} size={230} level="M" includeMargin />
          ) : (
            <div style={{ width: 230, height: 230, display: 'grid', placeItems: 'center' }}>
              Generating QR...
            </div>
          )}
        </div>

        <div>
          <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>{user?.fullName || 'OfflinePay User'}</div>
          <div className="mono" style={{ fontSize: '0.86rem', color: 'var(--color-text-muted)', marginTop: '2px' }}>
            {payeeHandle}
          </div>
          {amount && Number(amount) > 0 && (
            <div className="badge badge-info" style={{ marginTop: '8px' }}>
              Requested: {formatCurrency(amount)}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '10px', width: '100%' }}>
          <button type="button" className="btn btn-primary" onClick={handleDownloadQr}>
            <Download size={16} /> Download QR
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleShareQr}>
            <Share2 size={16} /> Share QR
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleCopyHandle}>
            <Copy size={16} /> Copy Handle
          </button>
        </div>
      </section>

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div>
          <h2 className="card-title">Customize Payment Request</h2>
          <p className="card-subtitle">Optional amount and note embedded in the QR code</p>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="receive-amount">
            Request Amount (Optional, INR)
          </label>
          <input
            id="receive-amount"
            type="number"
            min="1"
            step="0.01"
            placeholder="Leave blank for open amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="input tabular"
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="receive-note">
            Payment Note (Optional)
          </label>
          <input
            id="receive-note"
            type="text"
            maxLength={80}
            placeholder="e.g. Coffee bill, Rent share"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="input"
          />
        </div>

        <div className="alert alert-info">
          <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div style={{ fontSize: '0.83rem' }}>
            <strong>Privacy Safe Payload:</strong> Only non-sensitive routing metadata (name,
            handle/phone, optional amount, request ID, and integrity digest) is encoded. Passwords,
            tokens, and credentials are never included.
          </div>
        </div>

        <div>
          <div className="form-label" style={{ marginBottom: '6px' }}>
            Encoded Payload Preview (v1.0)
          </div>
          <pre
            className="mono"
            style={{
              margin: 0,
              padding: '12px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--color-bg-subtle)',
              border: '1px solid var(--color-border)',
              fontSize: '0.74rem',
              overflowX: 'auto',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-all',
            }}
          >
            {qrPayload}
          </pre>
        </div>
      </section>
    </div>
  );
}
