import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  QrCode,
  ScanLine,
  ShieldCheck,
  ShieldX,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { useWallet } from '../../context/WalletContext';
import { useNotification } from '../../context/NotificationContext';
import { deviceApi } from '../../api/deviceApi';
import { paymentApi } from '../../api/paymentApi';
import {
  createSignedPaymentPacket,
  exportDevicePublicKey,
  importPublicKeyFromJwk,
  verifySignedPaymentPacket,
} from '../../services/crypto/deviceCrypto';
import { validateSignedPacketStructure } from '../../services/crypto/paymentPacket';
import { generatePaymentQRCode } from '../../services/qr/qrService';
import {
  getCachedSenderPublicKey,
  getDeviceKeyPair,
} from '../../services/indexeddb/offlineDb';
import { DEMO_CONTACTS } from '../../services/offline/demoStore';
import { normalizeAmountString, validateAmount } from '../../utils/validators';
import {
  formatCurrency,
  formatDateTime,
  formatRelativeExpiry,
  truncateId,
} from '../../utils/formatters';
import { Card, CardHeader } from '../../components/common/Card';
import { Badge, DemoBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/EmptyState';
import { QRCodeDisplay } from '../../components/payment/QRCodeDisplay';
import { QRScanner } from '../../components/payment/QRScanner';
import { PacketInspector } from '../../components/payment/PacketInspector';

export function PaymentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'receive' ? 'receive' : 'send';
  const [activeTab, setActiveTab] = useState(initialTab);

  const switchTab = (tab) => {
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
  };

  return (
    <div className="space-y-6">
      {/* Mode Switcher */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
        <button
          type="button"
          onClick={() => switchTab('send')}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === 'send'
              ? 'bg-navy-900 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <ArrowUpRight className="h-4 w-4" />
          Send Offline Payment
        </button>
        <button
          type="button"
          onClick={() => switchTab('receive')}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === 'receive'
              ? 'bg-navy-900 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <ScanLine className="h-4 w-4" />
          Receive &amp; Scan QR
        </button>
      </div>

      {activeTab === 'send' ? <SendOfflinePanel /> : <ReceiveOfflinePanel />}
    </div>
  );
}

// ==========================================
// SENDER PANEL
// ==========================================
function SendOfflinePanel() {
  const { isDemoMode } = useAuth();
  const {
    accountKey,
    currentDevice,
    hasLocalKeyPair,
    authorizations,
    walletSummary,
    recordSentPaymentLocally,
  } = useWallet();
  const { notify } = useNotification();

  const activeAuthorizations = authorizations.filter((a) => a.status === 'ACTIVE');

  const [receiverAccountNumber, setReceiverAccountNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [authorizationId, setAuthorizationId] = useState('');
  const [expiryMinutes, setExpiryMinutes] = useState('15');
  const [formError, setFormError] = useState('');
  const [generating, setGenerating] = useState(false);

  const [signedPacket, setSignedPacket] = useState(null);
  const [qrCodeUrl, setQrCodeUrl] = useState(null);
  const [selfTest, setSelfTest] = useState(null);

  const selectedAuth =
    activeAuthorizations.find((a) => a.authorizationId === authorizationId) ||
    activeAuthorizations[0] ||
    null;

  const canSign = Boolean(currentDevice && currentDevice.status === 'ACTIVE' && hasLocalKeyPair);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!canSign) {
      setFormError('Register this browser device with an ECDSA P-256 key pair first.');
      return;
    }

    if (!receiverAccountNumber.trim()) {
      setFormError('Enter or select a receiver account number.');
      return;
    }

    const effectiveAuthId = selectedAuth?.authorizationId || authorizationId.trim();
    if (!effectiveAuthId) {
      setFormError(
        isDemoMode
          ? 'Create an active offline authorization before sending.'
          : 'Enter a valid backend Authorization ID.'
      );
      return;
    }

    const maxAllowed = selectedAuth
      ? Math.min(selectedAuth.remainingAmount, walletSummary?.maxTransactionLimit || Infinity)
      : walletSummary?.maxTransactionLimit || 100000;

    const amountErr = validateAmount(amount, {
      min: 0.01,
      max: maxAllowed,
      label: 'Payment amount',
    });
    if (amountErr) {
      setFormError(
        selectedAuth && Number(amount) > selectedAuth.remainingAmount
          ? `Amount exceeds remaining authorization balance (${formatCurrency(selectedAuth.remainingAmount)}).`
          : amountErr
      );
      return;
    }

    setGenerating(true);
    try {
      if (!accountKey) {
        throw new Error('Authenticated account email is required before signing.');
      }
      const keyPair = await getDeviceKeyPair(accountKey);
      if (!keyPair) {
        throw new Error(
          'No ECDSA key pair found for this authenticated account. Register this browser device first.'
        );
      }

      // Ensure the loaded private key matches the registered public key for this device
      const cachedSenderKey = await getCachedSenderPublicKey(currentDevice.deviceIdentifier);
      if (cachedSenderKey?.publicKey) {
        const exportedLocalPub = await exportDevicePublicKey(keyPair.publicKey);
        const localJwk = JSON.parse(exportedLocalPub);
        const cachedJwk =
          typeof cachedSenderKey.publicKey === 'string'
            ? JSON.parse(cachedSenderKey.publicKey)
            : cachedSenderKey.publicKey;
        if (localJwk.x !== cachedJwk.x || localJwk.y !== cachedJwk.y) {
          throw new Error(
            'Key mismatch: local account key pair does not match the registered device public key.'
          );
        }
      }

      const normalizedAmount = normalizeAmountString(amount);
      const expiresAt = Date.now() + Number(expiryMinutes) * 60 * 1000;

      // Build and sign using EXACT backend-compatible payload & ECDSA P-256 SHA-256
      const packet = await createSignedPaymentPacket(
        {
          senderDeviceIdentifier: currentDevice.deviceIdentifier,
          authorizationId: effectiveAuthId,
          receiverAccountNumber: receiverAccountNumber.trim(),
          amount: normalizedAmount,
          expiresAt,
        },
        keyPair.privateKey
      );

      // Perform immediate client-side cryptographic self-test
      const exportedPub = await exportDevicePublicKey(keyPair.publicKey);
      const reimportedPub = await importPublicKeyFromJwk(exportedPub);
      const originalValid = await verifySignedPaymentPacket(packet, keyPair.publicKey);
      const reimportedValid = await verifySignedPaymentPacket(packet, reimportedPub);
      const tamperedValid = await verifySignedPaymentPacket(
        { ...packet, amount: (Number(packet.amount) + 100).toFixed(2) },
        reimportedPub
      );

      if (!originalValid || !reimportedValid || tamperedValid) {
        throw new Error('Cryptographic self-verification failed. Packet was not issued.');
      }

      const qrUrl = await generatePaymentQRCode(packet);
      await recordSentPaymentLocally(packet, { authorizationId: selectedAuth?.authorizationId });

      setSignedPacket(packet);
      setQrCodeUrl(qrUrl);
      setSelfTest({
        originalValid,
        reimportedValid,
        tamperRejected: !tamperedValid,
      });

      notify({
        title: 'Signed QR payment created',
        message: 'Stored locally as PENDING until verified and settled by the backend.',
        tone: 'success',
      });
    } catch (err) {
      setFormError(err?.message || 'Failed to generate signed payment packet.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1.05fr_1fr]">
      <Card>
        <CardHeader
          title="Construct & Sign Payment Packet"
          subtitle="Creates a version 1 OfflinePay packet signed with your non-extractable ECDSA P-256 private key"
          action={isDemoMode ? <DemoBadge /> : <Badge tone="info">Backend Compatible</Badge>}
        />

        {!canSign && (
          <div className="mb-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Device Registration Required</p>
              <p className="mt-0.5">
                Register this browser device to generate an ECDSA P-256 key pair before signing offline payments.{' '}
                <Link to="/devices" className="font-semibold underline">
                  Go to Devices →
                </Link>
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleGenerate} className="space-y-4">
          <div>
            <label htmlFor="pay-receiver" className="mb-1.5 block text-xs font-medium text-slate-700">
              Receiver Account Number
            </label>
            <input
              id="pay-receiver"
              type="text"
              value={receiverAccountNumber}
              onChange={(e) => {
                setReceiverAccountNumber(e.target.value);
                setFormError('');
              }}
              placeholder="e.g. OFP-5510-6290-3011"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
            />
            {isDemoMode && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {DEMO_CONTACTS.map((c) => (
                  <button
                    key={c.accountNumber}
                    type="button"
                    onClick={() => setReceiverAccountNumber(c.accountNumber)}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-brand-300 hover:bg-indigo-50"
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="pay-auth" className="mb-1.5 block text-xs font-medium text-slate-700">
              Offline Authorization
            </label>
            {activeAuthorizations.length > 0 ? (
              <select
                id="pay-auth"
                value={selectedAuth?.authorizationId || ''}
                onChange={(e) => setAuthorizationId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
              >
                {activeAuthorizations.map((a) => (
                  <option key={a.authorizationId} value={a.authorizationId}>
                    {a.deviceName} — Remaining: {formatCurrency(a.remainingAmount)}
                  </option>
                ))}
              </select>
            ) : isDemoMode ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
                No active authorization found.{' '}
                <Link to="/authorizations" className="font-semibold underline">
                  Issue one now →
                </Link>
              </div>
            ) : (
              <input
                id="pay-auth"
                type="text"
                value={authorizationId}
                onChange={(e) => setAuthorizationId(e.target.value)}
                placeholder="Enter backend Authorization UUID"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
              />
            )}
            {selectedAuth && (
              <p className="mt-1 text-[11px] text-slate-500">
                Authorized {formatCurrency(selectedAuth.authorizedAmount)} · Remaining{' '}
                <strong className="text-emerald-700">{formatCurrency(selectedAuth.remainingAmount)}</strong> ·{' '}
                {formatRelativeExpiry(selectedAuth.expiresAt)}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pay-amount" className="mb-1.5 block text-xs font-medium text-slate-700">
                Amount (INR)
              </label>
              <input
                id="pay-amount"
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setFormError('');
                }}
                placeholder="200.00"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 tabular-nums focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
              />
            </div>

            <div>
              <label htmlFor="pay-expiry" className="mb-1.5 block text-xs font-medium text-slate-700">
                Packet Expiry
              </label>
              <select
                id="pay-expiry"
                value={expiryMinutes}
                onChange={(e) => setExpiryMinutes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
              >
                <option value="5">5 minutes</option>
                <option value="15">15 minutes</option>
                <option value="60">1 hour</option>
                <option value="360">6 hours</option>
                <option value="1440">24 hours</option>
              </select>
            </div>
          </div>

          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}

          <Button type="submit" loading={generating} disabled={!canSign} icon={QrCode} className="w-full py-2.5">
            Sign Packet &amp; Generate QR Code
          </Button>
        </form>
      </Card>

      <div className="space-y-4">
        {qrCodeUrl && signedPacket ? (
          <>
            <QRCodeDisplay
              qrCodeUrl={qrCodeUrl}
              packet={signedPacket}
              onReset={() => {
                setSignedPacket(null);
                setQrCodeUrl(null);
                setSelfTest(null);
                setAmount('');
              }}
            />

            {selfTest && (
              <Card padding="p-4">
                <div className="mb-2 text-xs font-semibold text-slate-900">
                  Local Cryptographic Self-Check
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-emerald-800">
                    <div className="font-semibold">Original</div>
                    <div>{selfTest.originalValid ? 'Verified' : 'Failed'}</div>
                  </div>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-emerald-800">
                    <div className="font-semibold">Re-imported Key</div>
                    <div>{selfTest.reimportedValid ? 'Verified' : 'Failed'}</div>
                  </div>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-emerald-800">
                    <div className="font-semibold">Tamper Test</div>
                    <div>{selfTest.tamperRejected ? 'Rejected' : 'Warning'}</div>
                  </div>
                </div>
              </Card>
            )}

            <PacketInspector packet={signedPacket} />
          </>
        ) : (
          <Card className="flex h-full min-h-[340px] items-center justify-center">
            <EmptyState
              icon={QrCode}
              title="Signed QR code will appear here"
              description="Once you sign a payment packet, you can display, download, copy the JSON payload, or inspect the deterministic signing string."
            />
          </Card>
        )}
      </div>
    </div>
  );
}

// ==========================================
// RECEIVER PANEL
// ==========================================
function ReceiveOfflinePanel() {
  const { isDemoMode } = useAuth();
  const { isOnline } = useNetwork();
  const { cachePublicKey, acceptReceivedPaymentLocally, rejectReceivedPaymentLocally } = useWallet();
  const { notify } = useNotification();

  const [scannerOpen, setScannerOpen] = useState(true);
  const [verification, setVerification] = useState(null);
  const [decodedPacket, setDecodedPacket] = useState(null);
  const [scanError, setScanError] = useState('');
  const [saving, setSaving] = useState(false);
  const [serverVerifyState, setServerVerifyState] = useState(null); // { loading, verified, message }

  const handleReset = () => {
    setDecodedPacket(null);
    setVerification(null);
    setScanError('');
    setServerVerifyState(null);
    setScannerOpen(true);
  };

  const handleVerifyWithServer = async () => {
    if (!decodedPacket || !isOnline || isDemoMode) return;
    setServerVerifyState({ loading: true, verified: null, message: 'Checking with backend...' });
    try {
      const res = await paymentApi.verifyPaymentPacket(decodedPacket);
      setServerVerifyState({
        loading: false,
        verified: res.verified,
        message: res.message || (res.verified ? 'Server verified packet.' : 'Server rejected packet.'),
      });
    } catch (err) {
      setServerVerifyState({
        loading: false,
        verified: false,
        message: err?.message || 'Backend packet verification failed.',
      });
    }
  };

  const handlePacketDecoded = useCallback(
    async (packet) => {
      setScanError('');
      setDecodedPacket(packet);
      setScannerOpen(false);

      // 1. Validate packet structure & expiry
      const structure = validateSignedPacketStructure(packet);
      if (!structure.valid) {
        setVerification({
          stage: 'INVALID_STRUCTURE',
          signatureValid: false,
          structureValid: false,
          isExpired: structure.isExpired,
          keySource: null,
          errors: structure.errors,
          message: structure.errors[0] || 'Invalid payment packet structure.',
        });
        return;
      }

      try {
        // 2. Look up sender public key: IndexedDB cache first -> backend GET /devices/{id}/public-key
        let publicKeyJwkString = null;
        let keySource = null;
        let deviceStatus = 'UNKNOWN';

        const cached = await getCachedSenderPublicKey(packet.senderDeviceIdentifier);
        if (cached && cached.status === 'ACTIVE') {
          publicKeyJwkString = cached.publicKey;
          keySource = 'CACHE';
          deviceStatus = cached.status;
        } else if (isOnline) {
          try {
            const response = await deviceApi.getDevicePublicKey(packet.senderDeviceIdentifier);
            if (response.deviceIdentifier !== packet.senderDeviceIdentifier) {
              throw new Error('Sender device identifier mismatch from backend.');
            }
            if (response.status !== 'ACTIVE') {
              throw new Error(`Sender device status is ${response.status} (must be ACTIVE).`);
            }
            if (!response.publicKey) {
              throw new Error('Sender public key not found on backend.');
            }
            publicKeyJwkString = response.publicKey;
            deviceStatus = response.status;
            keySource = 'BACKEND';
            await cachePublicKey({
              deviceIdentifier: response.deviceIdentifier,
              publicKey: response.publicKey,
              status: response.status,
            });
          } catch (apiErr) {
            setVerification({
              stage: 'KEY_UNAVAILABLE',
              signatureValid: false,
              structureValid: true,
              isExpired: structure.isExpired,
              keySource: 'UNAVAILABLE',
              deviceStatus: 'UNVERIFIED',
              errors: [apiErr?.message || 'Sender public key could not be retrieved.'],
              message:
                'Could not locate sender public key locally or from backend. Connect online to fetch it first.',
            });
            return;
          }
        } else {
          setVerification({
            stage: 'KEY_UNAVAILABLE',
            signatureValid: false,
            structureValid: true,
            isExpired: structure.isExpired,
            keySource: 'UNAVAILABLE',
            deviceStatus: 'OFFLINE_UNKNOWN',
            errors: ['Sender public key is not cached in IndexedDB and you are offline.'],
            message:
              'Cannot verify signature offline without a cached sender public key. Reconnect once to cache the device key.',
          });
          return;
        }

        // 3. Import public key & verify ECDSA P-256 signature
        const publicKey = await importPublicKeyFromJwk(publicKeyJwkString);
        const isSigValid = await verifySignedPaymentPacket(packet, publicKey);

        if (!isSigValid) {
          setVerification({
            stage: 'INVALID_SIGNATURE',
            signatureValid: false,
            structureValid: true,
            isExpired: structure.isExpired,
            keySource,
            deviceStatus,
            errors: ['ECDSA P-256 signature mismatch — packet may be altered or forged.'],
            message: 'Digital signature verification FAILED. Reject this payment.',
          });
          return;
        }

        // 4. Success — clearly distinguish Locally Verified (NOT settled!)
        setVerification({
          stage: structure.isExpired ? 'EXPIRED' : 'VERIFIED',
          signatureValid: true,
          structureValid: true,
          isExpired: structure.isExpired,
          keySource,
          deviceStatus,
          errors: structure.isExpired ? ['This payment packet has expired.'] : [],
          message: structure.isExpired
            ? 'Signature is valid, but this packet has EXPIRED. Do not accept.'
            : 'Signature locally verified. Accepting saves it as PENDING synchronization (not yet settled by backend).',
        });
      } catch (err) {
        setVerification({
          stage: 'ERROR',
          signatureValid: false,
          structureValid: true,
          isExpired: structure.isExpired,
          keySource: null,
          errors: [err?.message || 'Unexpected verification error.'],
          message: err?.message || 'Verification failed.',
        });
      }
    },
    [isOnline, cachePublicKey]
  );

  const handleAccept = async () => {
    if (!decodedPacket || !verification?.signatureValid || verification.isExpired) return;
    setSaving(true);
    try {
      await acceptReceivedPaymentLocally(decodedPacket, { keySource: verification.keySource });
      notify({
        title: 'Saved locally as PENDING',
        message: 'This payment is locally verified and queued for future backend settlement.',
        tone: 'success',
      });
      handleReset();
    } catch (err) {
      const code = err?.code;
      if (code === 'DUPLICATE_PAYMENT') {
        notify({
          title: 'Duplicate payment',
          message: err.message,
          tone: 'warning',
        });
      } else if (code === 'PAYMENT_CONFLICT' || code === 'PUBLIC_KEY_CONFLICT') {
        notify({
          title: 'Security conflict',
          message: err.message,
          tone: 'danger',
        });
      } else {
        notify({
          title: 'Storage failure',
          message: err?.message || 'Unable to save payment in IndexedDB.',
          tone: 'danger',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleReject = async () => {
    if (!decodedPacket) return;
    setSaving(true);
    try {
      const reason = verification?.errors?.[0] || 'Rejected by receiver';
      await rejectReceivedPaymentLocally(decodedPacket, reason);
      notify({
        title: 'Payment rejected',
        message: 'Recorded locally as REJECTED for audit visibility.',
        tone: 'warning',
      });
      handleReset();
    } catch (err) {
      notify({
        title: 'Reject failed',
        message: err?.message || 'Unable to save rejection log.',
        tone: 'danger',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1.05fr_1fr]">
      <Card>
        <CardHeader
          title="Scan Incoming Payment QR"
          subtitle="Use camera, upload a PNG QR image, or paste a signed JSON packet"
          action={
            !scannerOpen && (
              <Button variant="secondary" size="sm" onClick={handleReset}>
                Scan Another
              </Button>
            )
          }
        />

        {scanError && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
            {scanError}
          </div>
        )}

        {scannerOpen ? (
          <QRScanner
            onPacketDecoded={handlePacketDecoded}
            onError={(msg) => setScanError(msg)}
          />
        ) : (
          <div className="space-y-4">
            <PacketInspector packet={decodedPacket} title="Decoded Packet Details" />
            <Button variant="secondary" className="w-full" onClick={handleReset}>
              Open Scanner Again
            </Button>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader
          title="Verification & Decision"
          subtitle="Local cryptographic verification does NOT mean the backend has settled funds"
        />

        {!verification || !decodedPacket ? (
          <EmptyState
            icon={ShieldCheck}
            title="Awaiting QR packet"
            description="Scan a sender's QR code to inspect packet structure, expiry, sender device key source, and ECDSA P-256 signature."
          />
        ) : (
          <div className="space-y-4">
            {/* Verification Status Banner */}
            <div
              className={`flex items-start gap-3 rounded-xl border p-4 text-xs ${
                verification.stage === 'VERIFIED'
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-950'
                  : verification.stage === 'EXPIRED'
                    ? 'border-amber-200 bg-amber-50 text-amber-950'
                    : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              {verification.stage === 'VERIFIED' ? (
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
              ) : (
                <ShieldX className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              )}
              <div>
                <div className="font-semibold">
                  {verification.stage === 'VERIFIED'
                    ? 'Locally Verified — Not Yet Settled'
                    : verification.stage === 'EXPIRED'
                      ? 'Packet Expired'
                      : verification.stage === 'KEY_UNAVAILABLE'
                        ? 'Sender Public Key Unavailable'
                        : 'Verification Failed'}
                </div>
                <p className="mt-0.5 leading-relaxed">{verification.message}</p>
              </div>
            </div>

            {/* Check Matrix */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                { label: 'Structure', ok: verification.structureValid },
                { label: 'Expiry Check', ok: !verification.isExpired },
                { label: 'ECDSA Signature', ok: verification.signatureValid },
                { label: `Key (${verification.keySource || 'None'})`, ok: verification.keySource === 'CACHE' || verification.keySource === 'BACKEND' },
              ].map((check) => (
                <div
                  key={check.label}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                    check.ok
                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                      : 'border-rose-200 bg-rose-50/70 text-rose-800'
                  }`}
                >
                  <span className="font-medium">{check.label}</span>
                  {check.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 text-rose-600" />
                  )}
                </div>
              ))}
            </div>

            {/* Payment Details */}
            <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-1 text-xs">
              <div className="flex justify-between gap-3 py-2.5">
                <dt className="text-slate-500">Amount</dt>
                <dd className="tabular-nums text-base font-semibold text-slate-900">
                  {formatCurrency(decodedPacket.amount, decodedPacket.currency)}
                </dd>
              </div>
              <div className="flex justify-between gap-3 py-2.5">
                <dt className="text-slate-500">Payment ID</dt>
                <dd className="font-mono text-slate-800">{truncateId(decodedPacket.paymentId, 10, 6)}</dd>
              </div>
              <div className="flex justify-between gap-3 py-2.5">
                <dt className="text-slate-500">Receiver Account</dt>
                <dd className="font-mono text-slate-800">{decodedPacket.receiverAccountNumber || '—'}</dd>
              </div>
              <div className="flex justify-between gap-3 py-2.5">
                <dt className="text-slate-500">Sender Device</dt>
                <dd className="font-mono text-slate-800">{truncateId(decodedPacket.senderDeviceIdentifier, 10, 6)}</dd>
              </div>
              <div className="flex justify-between gap-3 py-2.5">
                <dt className="text-slate-500">Authorization ID</dt>
                <dd className="font-mono text-slate-800">{truncateId(decodedPacket.authorizationId, 10, 6)}</dd>
              </div>
              <div className="flex justify-between gap-3 py-2.5">
                <dt className="text-slate-500">Expires At</dt>
                <dd className={verification.isExpired ? 'font-semibold text-rose-700' : 'text-slate-800'}>
                  {formatDateTime(decodedPacket.expiresAt)}
                </dd>
              </div>
            </dl>

            {/* Optional Backend Packet Pre-Check (does not settle; keeps offline workflow intact) */}
            {!isDemoMode && isOnline && verification.signatureValid && !verification.isExpired && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-slate-700">Optional Server Verification</span>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={serverVerifyState?.loading}
                    onClick={handleVerifyWithServer}
                  >
                    Verify Packet with Server
                  </Button>
                </div>
                {serverVerifyState && !serverVerifyState.loading && (
                  <p
                    className={
                      serverVerifyState.verified ? 'text-emerald-700' : 'text-rose-700'
                    }
                  >
                    {serverVerifyState.message}
                  </p>
                )}
              </div>
            )}

            {/* Accept / Reject Controls */}
            <div className="flex gap-2.5 pt-1">
              <Button
                variant="success"
                className="flex-1"
                disabled={!verification.signatureValid || verification.isExpired}
                loading={saving}
                icon={CheckCircle2}
                onClick={handleAccept}
              >
                Accept (Save as PENDING)
              </Button>
              <Button
                variant="danger"
                loading={saving}
                icon={XCircle}
                onClick={handleReject}
              >
                Reject
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
