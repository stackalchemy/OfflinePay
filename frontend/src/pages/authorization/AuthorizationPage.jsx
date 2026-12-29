import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, KeyRound, Loader2, Plus, RefreshCw, Smartphone } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { useWallet } from '../../context/WalletContext';
import { useNotification } from '../../context/NotificationContext';
import { toLocalDateTimeString } from '../../api/authorizationApi';
import { validateAmount } from '../../utils/validators';
import {
  AUTH_STATUS_META,
  formatCurrency,
  formatDateTime,
  formatRelativeExpiry,
  truncateId,
} from '../../utils/formatters';
import { Card, CardHeader } from '../../components/common/Card';
import { Badge, DemoBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';

export function AuthorizationPage() {
  const { isDemoMode } = useAuth();
  const { isOnline } = useNetwork();
  const {
    walletSummary,
    walletNotFound,
    devices,
    devicesLoading,
    refreshDevices,
    authorizations,
    authorizationsLoading,
    authorizationsError,
    authActionLoading,
    refreshAuthorizations,
    createOfflineAuthorization,
    revokeOfflineAuthorization,
  } = useWallet();
  const { notify } = useNotification();

  // In live mode, populate registered devices from GET /api/v1/devices when visiting this page
  useEffect(() => {
    if (!isDemoMode && isOnline) {
      refreshDevices().catch(() => {
        // Error surfaced through devicesError in WalletContext
      });
    }
  }, [isDemoMode, isOnline, refreshDevices]);

  const activeDevices = devices.filter((d) => d.status === 'ACTIVE');

  const [deviceIdentifier, setDeviceIdentifier] = useState('');
  const [amount, setAmount] = useState('');
  const [expiryHours, setExpiryHours] = useState('24');
  const [formError, setFormError] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [creating, setCreating] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revoking, setRevoking] = useState(false);

  const selectedDeviceId = deviceIdentifier || activeDevices[0]?.deviceIdentifier || '';
  const isBusy = creating || revoking || authActionLoading;

  const handleCreate = async (e) => {
    e.preventDefault();
    if (isBusy) return;
    setFormError('');

    if (!isDemoMode && !isOnline) {
      setFormError('Internet connectivity is required to create an offline authorization.');
      return;
    }

    if (!selectedDeviceId) {
      setFormError('Register and select an ACTIVE device first.');
      return;
    }

    const maxAllowed =
      isDemoMode && walletSummary?.availableBalance !== null && walletSummary?.availableBalance !== undefined
        ? walletSummary.availableBalance
        : walletSummary?.walletBalance !== null && walletSummary?.walletBalance !== undefined
          ? walletSummary.walletBalance
          : Infinity;

    const err = validateAmount(amount, {
      min: 0.01,
      max: maxAllowed,
      label: 'Authorization amount',
    });
    if (err) {
      setFormError(err);
      return;
    }

    // Format expiry as Java LocalDateTime (YYYY-MM-DDTHH:mm:ss, NO trailing Z)
    const expiresAt = toLocalDateTimeString(
      new Date(Date.now() + Number(expiryHours) * 3600000)
    );

    setCreating(true);
    try {
      await createOfflineAuthorization({
        deviceIdentifier: selectedDeviceId,
        amount: Number(Number(amount).toFixed(2)),
        expiryHours: Number(expiryHours),
        expiresAt,
      });
      setAmount('');
      notify({
        title: isDemoMode ? 'Offline authorization created (Demo)' : 'Offline authorization created',
        message: `${formatCurrency(amount)} reserved on the offline wallet.`,
        tone: 'success',
      });
    } catch (error) {
      const msg = error?.message || 'Unable to create authorization.';
      setFormError(msg);
      notify({ title: 'Creation failed', message: msg, tone: 'danger' });
    } finally {
      setCreating(false);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget || isBusy) return;
    setRevoking(true);
    try {
      await revokeOfflineAuthorization(revokeTarget.authorizationId);
      notify({
        title: isDemoMode ? 'Authorization revoked (Demo)' : 'Authorization revoked',
        message: 'Remaining unused reserved balance has been released.',
        tone: 'warning',
      });
      setRevokeTarget(null);
    } catch (error) {
      notify({
        title: 'Revocation failed',
        message: error?.message || 'Could not revoke authorization.',
        tone: 'danger',
      });
    } finally {
      setRevoking(false);
    }
  };

  const filtered = authorizations.filter((a) =>
    statusFilter === 'ALL' ? true : a.status === statusFilter
  );

  const counts = {
    ALL: authorizations.length,
    ACTIVE: authorizations.filter((a) => a.status === 'ACTIVE').length,
    EXPIRED: authorizations.filter((a) => a.status === 'EXPIRED').length,
    EXHAUSTED: authorizations.filter((a) => a.status === 'EXHAUSTED').length,
    REVOKED: authorizations.filter((a) => a.status === 'REVOKED').length,
  };

  const availableSubtitle =
    isDemoMode && walletSummary?.availableBalance !== null && walletSummary?.availableBalance !== undefined
      ? `Available to reserve: ${formatCurrency(walletSummary.availableBalance)}`
      : walletSummary?.walletBalance !== null && walletSummary?.walletBalance !== undefined
        ? `Wallet balance: ${formatCurrency(walletSummary.walletBalance)} (reserved check enforced by backend)`
        : 'Available balance: Not available';

  return (
    <div className="space-y-6">
      {!isDemoMode && walletNotFound && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <span>Create your offline wallet before issuing offline authorizations.</span>
          <Link
            to="/wallet"
            className="rounded-lg bg-amber-600 px-3 py-1.5 font-medium text-white hover:bg-amber-700"
          >
            Go to Offline Wallet
          </Link>
        </div>
      )}

      {!isDemoMode && authorizationsError && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
          role="alert"
        >
          <span>{authorizationsError}</span>
          <Button
            variant="secondary"
            size="sm"
            icon={RefreshCw}
            loading={authorizationsLoading}
            disabled={!isOnline}
            onClick={refreshAuthorizations}
          >
            Retry
          </Button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.45fr]">
        {/* Create Authorization Form */}
        <Card>
          <CardHeader
            title="Create Offline Authorization"
            subtitle={availableSubtitle}
            action={isDemoMode ? <DemoBadge /> : <Badge tone="success" dot>Live</Badge>}
          />

          {!isDemoMode && devicesLoading && activeDevices.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
              Loading registered devices…
            </div>
          ) : activeDevices.length === 0 ? (
            <EmptyState
              icon={Smartphone}
              title="No active devices"
              description="Register a device with an ECDSA P-256 key pair before creating an authorization."
              action={
                <Link
                  to="/devices"
                  className="inline-flex rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-brand-700"
                >
                  Register Device
                </Link>
              }
            />
          ) : (
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label htmlFor="auth-device" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Registered Device
                </label>
                <select
                  id="auth-device"
                  disabled={isBusy}
                  value={selectedDeviceId}
                  onChange={(e) => setDeviceIdentifier(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20 disabled:opacity-60"
                >
                  {activeDevices.map((d) => (
                    <option key={d.deviceIdentifier} value={d.deviceIdentifier}>
                      {d.deviceName} ({truncateId(d.deviceIdentifier, 8, 4)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="auth-amount" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Authorization Amount (INR)
                </label>
                <input
                  id="auth-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  disabled={isBusy}
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setFormError('');
                  }}
                  placeholder="e.g. 500.00"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 tabular-nums focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20 disabled:opacity-60"
                />
              </div>

              <div>
                <label htmlFor="auth-expiry" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Expiry Window
                </label>
                <select
                  id="auth-expiry"
                  disabled={isBusy}
                  value={expiryHours}
                  onChange={(e) => setExpiryHours(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20 disabled:opacity-60"
                >
                  <option value="1">1 hour</option>
                  <option value="6">6 hours</option>
                  <option value="24">24 hours</option>
                  <option value="72">3 days</option>
                  <option value="168">7 days</option>
                </select>
              </div>

              {formError && (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {formError}
                </p>
              )}

              <Button
                type="submit"
                loading={creating}
                disabled={isBusy || (!isDemoMode && (!isOnline || walletNotFound))}
                icon={Plus}
                className="w-full"
              >
                Issue Offline Authorization
              </Button>
            </form>
          )}
        </Card>

        {/* Authorizations List */}
        <Card>
          <CardHeader
            title="Offline Authorizations"
            subtitle="Active, expired, exhausted, and revoked offline spending allocations"
            action={
              !isDemoMode ? (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={RefreshCw}
                  loading={authorizationsLoading}
                  disabled={!isOnline}
                  onClick={refreshAuthorizations}
                >
                  Refresh
                </Button>
              ) : null
            }
          />

          {/* Status Filter Pills */}
          <div className="mb-4 flex flex-wrap gap-1.5">
            {['ALL', 'ACTIVE', 'EXPIRED', 'EXHAUSTED', 'REVOKED'].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  statusFilter === status
                    ? 'border-navy-900 bg-navy-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {status === 'ALL' ? 'All' : AUTH_STATUS_META[status]?.label || status}{' '}
                <span className="ml-1 opacity-75">{counts[status]}</span>
              </button>
            ))}
          </div>

          {!isDemoMode && authorizationsLoading && authorizations.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
              Loading authorizations…
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={KeyRound}
              title="No matching authorizations"
              description="Adjust the status filter or issue a new offline authorization."
            />
          ) : (
            <div className="space-y-3">
              {filtered.map((auth) => {
                const meta = AUTH_STATUS_META[auth.status] || AUTH_STATUS_META.EXPIRED;
                const authorizedNum = Number(auth.authorizedAmount ?? 0);
                const remainingNum = Number(auth.remainingAmount ?? 0);
                const used = Math.max(0, authorizedNum - remainingNum);
                const remainingPct =
                  authorizedNum > 0
                    ? Math.max(0, Math.min(100, Math.round((remainingNum / authorizedNum) * 100)))
                    : 0;

                const matchedDevice = auth.deviceIdentifier
                  ? devices.find((d) => d.deviceIdentifier === auth.deviceIdentifier)
                  : null;
                const displayDeviceName = auth.deviceName || matchedDevice?.deviceName || 'Offline Authorization';

                return (
                  <div
                    key={auth.authorizationId}
                    className={`rounded-xl border p-4 transition-colors ${
                      auth.status === 'ACTIVE'
                        ? 'border-slate-200 bg-white'
                        : 'border-slate-200/70 bg-slate-50/70'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {displayDeviceName}
                          </span>
                          <Badge tone={meta.tone} dot>
                            {meta.label}
                          </Badge>
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                          ID: {truncateId(auth.authorizationId, 12, 6)}
                          {auth.deviceIdentifier
                            ? ` · Device: ${truncateId(auth.deviceIdentifier, 8, 5)}`
                            : ''}
                        </div>
                      </div>
                      {auth.status === 'ACTIVE' && (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={Ban}
                          disabled={isBusy || (!isDemoMode && !isOnline)}
                          className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                          onClick={() => setRevokeTarget(auth)}
                        >
                          Revoke
                        </Button>
                      )}
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-3 text-xs">
                      <div>
                        <span className="text-slate-500">Authorized</span>
                        <div className="tabular-nums font-semibold text-slate-900">
                          {auth.authorizedAmount !== null && auth.authorizedAmount !== undefined
                            ? formatCurrency(auth.authorizedAmount)
                            : 'Not available'}
                        </div>
                      </div>
                      <div>
                        <span className="text-slate-500">Remaining</span>
                        <div className="tabular-nums font-semibold text-emerald-700">
                          {auth.remainingAmount !== null && auth.remainingAmount !== undefined
                            ? formatCurrency(auth.remainingAmount)
                            : 'Not available'}
                        </div>
                      </div>
                      <div>
                        <span className="text-slate-500">Spent</span>
                        <div className="tabular-nums font-medium text-slate-700">
                          {formatCurrency(used)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-200/70">
                      <div
                        className={`h-full rounded-full ${
                          auth.status === 'ACTIVE'
                            ? 'bg-emerald-500'
                            : auth.status === 'EXHAUSTED'
                              ? 'bg-amber-500'
                              : auth.status === 'REVOKED'
                                ? 'bg-rose-400'
                                : 'bg-slate-400'
                        }`}
                        style={{ width: `${remainingPct}%` }}
                      />
                    </div>

                    <div className="mt-2 flex flex-wrap justify-between gap-2 text-[11px] text-slate-500">
                      <span>Issued: {formatDateTime(auth.createdAt)}</span>
                      <span>
                        Expiry: {formatDateTime(auth.expiresAt)} ({formatRelativeExpiry(auth.expiresAt)})
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onClose={() => {
          if (!isBusy) setRevokeTarget(null);
        }}
        onConfirm={handleConfirmRevoke}
        loading={isBusy}
        variant="danger"
        title="Revoke Offline Authorization"
        message="Revoking immediately prevents this authorization from being used for new offline payments and releases its remaining unused reserved balance."
        details={
          revokeTarget
            ? [
                ...(revokeTarget.deviceName ? [{ label: 'Device', value: revokeTarget.deviceName }] : []),
                { label: 'Authorization ID', value: truncateId(revokeTarget.authorizationId, 10, 6) },
                { label: 'Remaining to Release', value: formatCurrency(revokeTarget.remainingAmount) },
              ]
            : []
        }
        confirmLabel="Revoke Authorization"
      />
    </div>
  );
}
