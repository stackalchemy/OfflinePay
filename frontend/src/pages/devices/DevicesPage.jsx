import { useEffect, useState } from 'react';
import {
  Ban,
  Fingerprint,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { useWallet } from '../../context/WalletContext';
import { useNotification } from '../../context/NotificationContext';
import { getDeviceKeyPair } from '../../services/indexeddb/offlineDb';
import { getPublicKeyFingerprint } from '../../services/crypto/deviceCrypto';
import {
  AUTH_STATUS_META,
  DEVICE_STATUS_META,
  formatDateTime,
  truncateId,
} from '../../utils/formatters';
import { Card, CardHeader } from '../../components/common/Card';
import { Badge, DemoBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';

export function DevicesPage() {
  const { isDemoMode } = useAuth();
  const { isOnline } = useNetwork();
  const {
    accountKey,
    currentDevice,
    hasLocalKeyPair,
    devices,
    authorizations,
    cachedPublicKeys,
    devicesLoading,
    devicesError,
    registerCurrentBrowserDevice,
    refreshDevices,
    revokeDeviceById,
  } = useWallet();
  const { notify } = useNotification();

  const [deviceName, setDeviceName] = useState('My Browser Device');
  const [fingerprint, setFingerprint] = useState('Checking...');
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revoking, setRevoking] = useState(false);

  const isCurrentDeviceActive = currentDevice?.status === 'ACTIVE';

  // Auto-load registered devices from GET /api/v1/devices in live mode
  useEffect(() => {
    if (!isDemoMode && isOnline) {
      refreshDevices().catch(() => {
        // Error surfaced through devicesError in WalletContext
      });
    }
  }, [isDemoMode, isOnline, refreshDevices]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (!accountKey) {
          if (active) setFingerprint('Not generated yet');
          return;
        }
        const pair = await getDeviceKeyPair(accountKey);
        if (!active) return;
        if (!pair) {
          setFingerprint('Not generated yet');
          return;
        }
        const fp = await getPublicKeyFingerprint(pair.publicKey);
        if (active) setFingerprint(fp);
      } catch {
        if (active) setFingerprint('Unavailable');
      }
    })();
    return () => {
      active = false;
    };
  }, [accountKey, hasLocalKeyPair, currentDevice]);

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!deviceName.trim()) return;
    try {
      const reg = await registerCurrentBrowserDevice(deviceName.trim());
      notify({
        title: isDemoMode ? 'Device registered (Demo)' : 'Device registered',
        message: `${reg.deviceName} is now linked with an ECDSA P-256 public key.`,
        tone: 'success',
      });
    } catch (err) {
      notify({
        title: 'Device registration failed',
        message: err?.message || 'Unable to register this device.',
        tone: 'danger',
      });
    }
  };

  const handleRefresh = async () => {
    try {
      await refreshDevices();
      notify({ title: 'Devices refreshed', message: 'Device list updated.', tone: 'info' });
    } catch (err) {
      notify({ title: 'Refresh failed', message: err?.message || 'Unable to load devices.', tone: 'danger' });
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await revokeDeviceById(revokeTarget.deviceIdentifier);
      notify({
        title: 'Device revoked',
        message: `${revokeTarget.deviceName} can no longer authorize offline payments.`,
        tone: 'warning',
      });
      setRevokeTarget(null);
    } catch (err) {
      notify({ title: 'Revocation failed', message: err?.message || 'Could not revoke device.', tone: 'danger' });
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Register Current Browser + Key Security */}
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader
            title="Register Current Browser Device"
            subtitle={
              isDemoMode
                ? 'Generates a real non-extractable ECDSA P-256 key pair in IndexedDB (demo registration)'
                : 'Generates a non-extractable ECDSA P-256 key pair and submits public key to POST /devices/register'
            }
            action={isDemoMode ? <DemoBadge /> : <Badge tone="info">Backend API</Badge>}
          />

          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label htmlFor="device-name" className="mb-1.5 block text-xs font-medium text-slate-700">
                Device Name
              </label>
              <input
                id="device-name"
                type="text"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder="e.g. Chrome Laptop — Primary"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
              />
            </div>

            {currentDevice && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold text-slate-800">Active Local Binding</span>
                  <Badge tone={(DEVICE_STATUS_META[currentDevice.status] || DEVICE_STATUS_META.ACTIVE).tone} dot>
                    {currentDevice.status}
                  </Badge>
                </div>
                <dl className="space-y-1 text-slate-600">
                  <div className="flex justify-between gap-3">
                    <dt>Device Identifier</dt>
                    <dd className="font-mono text-slate-900">{truncateId(currentDevice.deviceIdentifier, 12, 6)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt>Device Name</dt>
                    <dd className="font-medium text-slate-900">{currentDevice.deviceName}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt>Public Key Registered</dt>
                    <dd className="font-medium text-emerald-700">Yes (JWK EC P-256)</dd>
                  </div>
                </dl>
              </div>
            )}

            {!isDemoMode && isCurrentDeviceActive && (
              <p className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
                This browser is already registered as an <strong>ACTIVE</strong> device. Revoke it below before registering a new device to prevent duplicate active bindings.
              </p>
            )}

            <Button
              type="submit"
              loading={devicesLoading}
              disabled={
                !deviceName.trim() ||
                devicesLoading ||
                (!isDemoMode && (!isOnline || isCurrentDeviceActive))
              }
              icon={Smartphone}
              className="w-full"
            >
              {isCurrentDeviceActive
                ? 'Device Already Registered (Active)'
                : currentDevice
                  ? 'Generate Keys & Register New Device'
                  : 'Generate Keys & Register Device'}
            </Button>
          </form>
        </Card>

        <Card>
          <CardHeader
            title="Key Storage Security"
            subtitle="Hardware-style key isolation using Web Crypto API + IndexedDB"
          />
          <div className="space-y-3 text-xs">
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <div className="font-semibold text-emerald-900">Non-Extractable Private Key</div>
                <p className="mt-0.5 text-emerald-800/90">
                  Generated with <code className="font-mono">extractable: false</code>. Private keys are never exported, never sent to the backend, and never placed in <code className="font-mono">localStorage</code>.
                </p>
              </div>
            </div>

            <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-1">
              <div className="flex items-center justify-between py-2.5">
                <dt className="flex items-center gap-1.5 text-slate-500">
                  <KeyRound className="h-3.5 w-3.5" />
                  Algorithm
                </dt>
                <dd className="font-mono font-medium text-slate-900">ECDSA P-256 / SHA-256</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="flex items-center gap-1.5 text-slate-500">
                  <Fingerprint className="h-3.5 w-3.5" />
                  Public Key Fingerprint
                </dt>
                <dd className="font-mono text-slate-800">{fingerprint}</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">IndexedDB Key Store</dt>
                <dd className="font-mono text-slate-800">OfflinePayDB.deviceKeys</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Cached Sender Keys</dt>
                <dd className="font-medium text-slate-900">{cachedPublicKeys.length}</dd>
              </div>
            </dl>
          </div>
        </Card>
      </div>

      {/* Devices List */}
      <Card>
        <CardHeader
          title="Registered Devices"
          subtitle="Active and revoked devices with associated offline authorizations"
          action={
            <Button variant="secondary" size="sm" icon={RefreshCw} onClick={handleRefresh} loading={devicesLoading}>
              Refresh Devices
            </Button>
          }
        />

        {devicesError && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
            {devicesError}
          </div>
        )}

        {devices.length === 0 ? (
          <EmptyState
            icon={Smartphone}
            title="No registered devices loaded"
            description="Register this browser device above or click Refresh Devices to fetch from the backend."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {devices.map((device) => {
              const meta = DEVICE_STATUS_META[device.status] || DEVICE_STATUS_META.UNREGISTERED;
              const linkedAuth = authorizations.find(
                (a) => a.deviceIdentifier === device.deviceIdentifier
              );

              return (
                <div
                  key={device.deviceIdentifier}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">{device.deviceName}</span>
                          {device.isCurrentDevice && <Badge tone="info">This Browser</Badge>}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {device.deviceIdentifier}
                        </div>
                      </div>
                      <Badge tone={meta.tone} dot>
                        {meta.label}
                      </Badge>
                    </div>

                    <dl className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Public Key</dt>
                        <dd
                          className={
                            device.publicKeyRegistered === true
                              ? 'font-medium text-emerald-700'
                              : 'text-slate-600'
                          }
                        >
                          {device.publicKeyRegistered === true
                            ? 'Registered (Local Match)'
                            : device.status === 'REVOKED'
                              ? 'Revoked'
                              : 'Not returned by list DTO'}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Registered At</dt>
                        <dd className="text-slate-700">{formatDateTime(device.registeredAt)}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Associated Authorization</dt>
                        <dd>
                          {linkedAuth ? (
                            <Badge tone={(AUTH_STATUS_META[linkedAuth.status] || AUTH_STATUS_META.EXPIRED).tone}>
                              {linkedAuth.status}
                            </Badge>
                          ) : (
                            <span className="text-slate-400">None</span>
                          )}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {device.status === 'ACTIVE' && (
                    <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={Ban}
                        className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                        onClick={() => setRevokeTarget(device)}
                      >
                        Revoke Device
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        onConfirm={handleConfirmRevoke}
        loading={revoking}
        variant="danger"
        title="Revoke Registered Device"
        message="Revoking this device invalidates future offline signatures created by it. Pending packets already saved remain in history for audit."
        details={
          revokeTarget
            ? [
                { label: 'Device Name', value: revokeTarget.deviceName },
                { label: 'Device ID', value: truncateId(revokeTarget.deviceIdentifier, 12, 6) },
              ]
            : []
        }
        confirmLabel="Revoke Device"
      />
    </div>
  );
}
