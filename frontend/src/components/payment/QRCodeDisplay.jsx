import { useState } from 'react';
import { Check, Copy, Download, ShieldCheck } from 'lucide-react';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { formatCurrency, formatDateTime, formatRelativeExpiry, truncateId } from '../../utils/formatters';

export function QRCodeDisplay({ qrCodeUrl, packet, onReset }) {
  const [copied, setCopied] = useState(false);

  if (!qrCodeUrl || !packet) return null;

  const handleDownload = () => {
    const link = document.createElement('a');
    link.href = qrCodeUrl;
    link.download = `offlinepay-${packet.paymentId.slice(0, 8)}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(packet, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored safely
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">Signed Payment QR Code</h4>
          <p className="text-xs text-slate-500">Present this QR code to the receiver for local verification</p>
        </div>
        <Badge tone="info" dot>
          Locally Signed · Pending Sync
        </Badge>
      </div>

      <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-5">
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
          <img
            src={qrCodeUrl}
            alt={`OfflinePay payment QR for ${packet.paymentId}`}
            className="h-60 w-60 max-w-full object-contain"
          />
        </div>
        <div className="mt-4 text-center">
          <div className="tabular-nums text-2xl font-semibold tracking-tight text-slate-900">
            {formatCurrency(packet.amount, packet.currency)}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            To <span className="font-mono font-medium text-slate-800">{packet.receiverAccountNumber}</span>
          </p>
        </div>
      </div>

      <dl className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-1 text-xs">
        <div className="flex items-center justify-between gap-3 py-2">
          <dt className="text-slate-500">Payment ID</dt>
          <dd className="font-mono font-medium text-slate-900" title={packet.paymentId}>
            {truncateId(packet.paymentId, 10, 6)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-2">
          <dt className="text-slate-500">Sender Device</dt>
          <dd className="font-mono text-slate-800">{truncateId(packet.senderDeviceIdentifier, 10, 6)}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-2">
          <dt className="text-slate-500">Authorization ID</dt>
          <dd className="font-mono text-slate-800">{truncateId(packet.authorizationId, 10, 6)}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-2">
          <dt className="text-slate-500">Expires</dt>
          <dd className="font-medium text-slate-800">
            {formatDateTime(packet.expiresAt)} ({formatRelativeExpiry(packet.expiresAt)})
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-2">
          <dt className="flex items-center gap-1 text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Signature
          </dt>
          <dd className="font-mono text-emerald-700">ECDSA P-256 · SHA-256</dd>
        </div>
      </dl>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button icon={Download} onClick={handleDownload} className="flex-1">
          Download QR
        </Button>
        <Button variant="secondary" icon={copied ? Check : Copy} onClick={handleCopyJson}>
          {copied ? 'Copied' : 'Copy Packet'}
        </Button>
        {onReset && (
          <Button variant="ghost" onClick={onReset}>
            New Payment
          </Button>
        )}
      </div>
    </div>
  );
}
