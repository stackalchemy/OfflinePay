import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Info,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { useWallet } from '../../context/WalletContext';
import { useNotification } from '../../context/NotificationContext';
import { generateIdempotencyKey } from '../../services/crypto/deviceCrypto';
import { validateAmount } from '../../utils/validators';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import { Card, CardHeader, StatCard } from '../../components/common/Card';
import { Badge, DemoBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';

export function WalletPage() {
  const { isDemoMode } = useAuth();
  const { isOnline } = useNetwork();
  const {
    walletSummary,
    walletLoading,
    walletError,
    walletNotFound,
    walletActionLoading,
    refreshWallet,
    createMyWallet,
    ledger,
    loadWallet,
    withdrawWallet,
  } = useWallet();
  const { notify } = useNotification();

  const [loadAmount, setLoadAmount] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [loadError, setLoadError] = useState('');
  const [withdrawError, setWithdrawError] = useState('');
  const [pendingAction, setPendingAction] = useState(null); // { type: 'LOAD' | 'WITHDRAW', amount, idempotencyKey }
  const [submitting, setSubmitting] = useState(false);

  const isBusy = submitting || walletActionLoading;

  const handleCreateWallet = async () => {
    if (isBusy) return;
    try {
      await createMyWallet();
      notify({
        title: 'Offline wallet created',
        message: 'Your offline wallet is now active with a balance of ₹0.00.',
        tone: 'success',
      });
    } catch (err) {
      notify({
        title: 'Wallet creation failed',
        message: err?.message || 'Unable to create offline wallet.',
        tone: 'danger',
      });
    }
  };

  const handleRequestLoad = (e) => {
    e.preventDefault();
    setLoadError('');
    if (!walletSummary) {
      setLoadError('Offline wallet data is unavailable.');
      return;
    }

    const numeric = Number(loadAmount);
    const maxCandidates = [];
    if (walletSummary.mainAccountBalance !== null && walletSummary.mainAccountBalance !== undefined) {
      maxCandidates.push(walletSummary.mainAccountBalance);
    }
    if (walletSummary.maxWalletBalance !== null && walletSummary.maxWalletBalance !== undefined) {
      maxCandidates.push(Math.max(0, walletSummary.maxWalletBalance - (walletSummary.walletBalance || 0)));
    }
    if (walletSummary.maxTransactionLimit !== null && walletSummary.maxTransactionLimit !== undefined) {
      maxCandidates.push(walletSummary.maxTransactionLimit);
    }

    const err = validateAmount(loadAmount, {
      min: 0.01,
      max: maxCandidates.length > 0 ? Math.min(...maxCandidates) : Infinity,
      label: 'Load amount',
    });

    if (err) {
      if (
        walletSummary.mainAccountBalance !== null &&
        numeric > walletSummary.mainAccountBalance
      ) {
        setLoadError(
          `Insufficient main account balance (${formatCurrency(walletSummary.mainAccountBalance)}).`
        );
      } else {
        setLoadError(err);
      }
      return;
    }

    // Generate a fresh Idempotency-Key once per user-confirmed operation
    setPendingAction({
      type: 'LOAD',
      amount: Number(Number(loadAmount).toFixed(2)),
      idempotencyKey: generateIdempotencyKey(),
    });
  };

  const handleRequestWithdraw = (e) => {
    e.preventDefault();
    setWithdrawError('');
    if (!walletSummary) {
      setWithdrawError('Offline wallet data is unavailable.');
      return;
    }

    const maxWithdraw =
      walletSummary.availableBalance !== null && walletSummary.availableBalance !== undefined
        ? walletSummary.availableBalance
        : walletSummary.walletBalance;

    const err = validateAmount(withdrawAmount, {
      min: 0.01,
      max: maxWithdraw ?? Infinity,
      label: 'Withdrawal amount',
    });

    if (err) {
      if (maxWithdraw !== null && Number(withdrawAmount) > maxWithdraw) {
        setWithdrawError(
          walletSummary.availableBalance !== null
            ? `Exceeds available balance (${formatCurrency(walletSummary.availableBalance)}). Reserved funds are locked by active authorizations.`
            : `Exceeds current offline wallet balance (${formatCurrency(walletSummary.walletBalance)}).`
        );
      } else {
        setWithdrawError(err);
      }
      return;
    }

    setPendingAction({
      type: 'WITHDRAW',
      amount: Number(Number(withdrawAmount).toFixed(2)),
      idempotencyKey: generateIdempotencyKey(),
    });
  };

  const handleConfirmOperation = async () => {
    if (!pendingAction || isBusy) return;
    setSubmitting(true);
    try {
      if (pendingAction.type === 'LOAD') {
        await loadWallet(pendingAction.amount, { idempotencyKey: pendingAction.idempotencyKey });
        setLoadAmount('');
        setLoadError('');
        notify({
          title: isDemoMode ? 'Wallet loaded (Demo)' : 'Wallet loaded',
          message: `${formatCurrency(pendingAction.amount)} transferred to your offline wallet.`,
          tone: 'success',
        });
      } else {
        await withdrawWallet(pendingAction.amount, { idempotencyKey: pendingAction.idempotencyKey });
        setWithdrawAmount('');
        setWithdrawError('');
        notify({
          title: isDemoMode ? 'Withdrawal complete (Demo)' : 'Withdrawal complete',
          message: `${formatCurrency(pendingAction.amount)} returned to your main account.`,
          tone: 'success',
        });
      }
      setPendingAction(null);
    } catch (err) {
      const msg = err?.message || 'Unable to complete wallet operation.';
      if (pendingAction.type === 'LOAD') setLoadError(msg);
      else setWithdrawError(msg);
      notify({
        title: 'Operation failed',
        message: msg,
        tone: 'danger',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Initial loading state in real backend mode
  if (!isDemoMode && walletLoading && !walletSummary) {
    return (
      <Card>
        <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
          <div className="text-sm font-medium text-slate-800">Loading offline wallet…</div>
          <p className="text-xs text-slate-500">Fetching live balance, limits, and transaction ledger.</p>
        </div>
      </Card>
    );
  }

  // Confirmed 404 for first-time users — explicit creation button (never auto-created on GET)
  if (!isDemoMode && walletNotFound) {
    return (
      <Card>
        <EmptyState
          icon={Wallet}
          title="No Offline Wallet Yet"
          description="Your main account does not have an offline wallet yet. Create one to start loading funds and issuing offline authorizations."
          action={
            <Button
              icon={Plus}
              loading={isBusy}
              disabled={!isOnline}
              onClick={handleCreateWallet}
            >
              Create Offline Wallet
            </Button>
          }
        />
      </Card>
    );
  }

  // Real backend error or offline with no loaded wallet (never falls back to demo data)
  if (!walletSummary) {
    return (
      <Card>
        <EmptyState
          icon={Wallet}
          title="Offline Wallet Unavailable"
          description={walletError || 'Unable to retrieve your offline wallet from the backend.'}
          action={
            <Button
              variant="secondary"
              icon={RefreshCw}
              loading={walletLoading}
              disabled={!isOnline}
              onClick={refreshWallet}
            >
              Retry
            </Button>
          }
        />
      </Card>
    );
  }

  const hasMaxBalance =
    walletSummary.maxWalletBalance !== null &&
    walletSummary.maxWalletBalance !== undefined &&
    walletSummary.maxWalletBalance > 0;
  const utilizationPct = hasMaxBalance
    ? Math.min(100, Math.round((walletSummary.walletBalance / walletSummary.maxWalletBalance) * 100))
    : null;

  const hasReservedData =
    walletSummary.reservedBalance !== null && walletSummary.reservedBalance !== undefined;
  const hasAvailableData =
    walletSummary.availableBalance !== null && walletSummary.availableBalance !== undefined;
  const reservedPct =
    hasReservedData && walletSummary.walletBalance > 0
      ? Math.min(100, Math.round((walletSummary.reservedBalance / walletSummary.walletBalance) * 100))
      : null;

  const maxAvailableWithdraw = hasAvailableData
    ? walletSummary.availableBalance
    : walletSummary.walletBalance;

  return (
    <div className="space-y-6">
      {!isDemoMode && walletError && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
          role="alert"
        >
          <span>{walletError}</span>
          <Button
            variant="secondary"
            size="sm"
            icon={RefreshCw}
            loading={walletLoading}
            disabled={!isOnline}
            onClick={refreshWallet}
          >
            Refresh
          </Button>
        </div>
      )}

      {/* Top Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Wallet Balance"
          value={
            walletSummary.walletBalance !== null && walletSummary.walletBalance !== undefined
              ? formatCurrency(walletSummary.walletBalance)
              : 'Not available'
          }
          sublabel={
            hasMaxBalance
              ? `Max: ${formatCurrency(walletSummary.maxWalletBalance)}`
              : 'Max balance: Not available'
          }
          icon={Wallet}
          accent="navy"
          badge={isDemoMode ? <DemoBadge /> : <Badge tone="success" dot>Live</Badge>}
        />
        <StatCard
          label="Reserved Balance"
          value={hasReservedData ? formatCurrency(walletSummary.reservedBalance) : 'Not available'}
          sublabel={hasReservedData ? 'Locked in active authorizations' : 'Pending API'}
          icon={Lock}
          accent="amber"
        />
        <StatCard
          label="Available Balance"
          value={hasAvailableData ? formatCurrency(walletSummary.availableBalance) : 'Not available'}
          sublabel={hasAvailableData ? 'Ready to withdraw or authorize' : 'Pending API'}
          icon={ShieldCheck}
          accent="emerald"
        />
        <StatCard
          label="Per-Tx Limit"
          value={
            walletSummary.maxTransactionLimit !== null &&
            walletSummary.maxTransactionLimit !== undefined
              ? formatCurrency(walletSummary.maxTransactionLimit)
              : 'Not available'
          }
          sublabel={`Status: ${walletSummary.walletStatus || 'Unknown'}`}
          icon={Info}
          accent="brand"
        />
      </div>

      {/* Formula Relationship Visualization */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Balance Allocation Formula</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Funds reserved by active offline authorizations cannot be withdrawn until revoked or expired.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={walletSummary.walletStatus === 'ACTIVE' ? 'success' : 'info'} dot>
              {walletSummary.walletStatus || 'Unknown'}
            </Badge>
            {!isDemoMode && (
              <Button
                variant="ghost"
                size="sm"
                icon={RefreshCw}
                loading={walletLoading}
                disabled={!isOnline}
                onClick={refreshWallet}
              >
                Refresh
              </Button>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
          <div className="flex flex-col">
            <span className="text-[11px] font-medium text-slate-500">Available Balance</span>
            <span className="tabular-nums font-semibold text-emerald-700">
              {hasAvailableData ? formatCurrency(walletSummary.availableBalance) : 'Pending API'}
            </span>
          </div>
          <span className="font-mono text-lg text-slate-400">=</span>
          <div className="flex flex-col">
            <span className="text-[11px] font-medium text-slate-500">Wallet Balance</span>
            <span className="tabular-nums font-semibold text-slate-900">
              {formatCurrency(walletSummary.walletBalance)}
            </span>
          </div>
          <span className="font-mono text-lg text-slate-400">−</span>
          <div className="flex flex-col">
            <span className="text-[11px] font-medium text-slate-500">Reserved Balance</span>
            <span className="tabular-nums font-semibold text-amber-700">
              {hasReservedData ? formatCurrency(walletSummary.reservedBalance) : 'Pending API'}
            </span>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 flex justify-between text-xs">
              <span className="text-slate-600">Wallet Capacity Used</span>
              <span className="tabular-nums font-medium text-slate-900">
                {utilizationPct !== null ? `${utilizationPct}%` : 'Not available'}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-brand-600 transition-all"
                style={{ width: `${utilizationPct ?? 0}%` }}
              />
            </div>
          </div>
          <div>
            <div className="mb-1.5 flex justify-between text-xs">
              <span className="text-slate-600">Share Locked in Authorizations</span>
              <span className="tabular-nums font-medium text-slate-900">
                {reservedPct !== null ? `${reservedPct}%` : 'Pending API'}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-amber-500 transition-all"
                style={{ width: `${reservedPct ?? 0}%` }}
              />
            </div>
          </div>
        </div>
      </Card>

      {/* Load & Withdraw Interfaces */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader
            title="Load Offline Wallet"
            subtitle={
              walletSummary.mainAccountBalance !== null &&
              walletSummary.mainAccountBalance !== undefined
                ? `From Main Account (${formatCurrency(walletSummary.mainAccountBalance)})`
                : 'From Main Account (balance unavailable)'
            }
          />
          <form onSubmit={handleRequestLoad} className="space-y-4">
            <div>
              <label htmlFor="load-amount" className="mb-1.5 block text-xs font-medium text-slate-700">
                Amount (INR)
              </label>
              <input
                id="load-amount"
                type="number"
                step="0.01"
                min="0.01"
                disabled={isBusy}
                value={loadAmount}
                onChange={(e) => {
                  setLoadAmount(e.target.value);
                  setLoadError('');
                }}
                placeholder="e.g. 1000.00"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 tabular-nums focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20 disabled:opacity-60"
              />
              {loadError && <p className="mt-1 text-xs text-rose-600">{loadError}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {[500, 1000, 2500, 5000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setLoadAmount(String(preset));
                    setLoadError('');
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-brand-300 hover:bg-indigo-50 disabled:opacity-50"
                >
                  +₹{preset.toLocaleString('en-IN')}
                </button>
              ))}
            </div>
            <Button
              type="submit"
              icon={ArrowDownLeft}
              disabled={isBusy || (!isDemoMode && !isOnline)}
              className="w-full"
            >
              Review &amp; Load Money
            </Button>
          </form>
        </Card>

        <Card>
          <CardHeader
            title="Withdraw to Main Account"
            subtitle={
              hasAvailableData
                ? `Available to withdraw: ${formatCurrency(walletSummary.availableBalance)}`
                : `Wallet balance: ${formatCurrency(walletSummary.walletBalance)} (reserved check enforced by backend)`
            }
          />
          <form onSubmit={handleRequestWithdraw} className="space-y-4">
            <div>
              <label htmlFor="withdraw-amount" className="mb-1.5 block text-xs font-medium text-slate-700">
                Amount (INR)
              </label>
              <input
                id="withdraw-amount"
                type="number"
                step="0.01"
                min="0.01"
                disabled={isBusy}
                value={withdrawAmount}
                onChange={(e) => {
                  setWithdrawAmount(e.target.value);
                  setWithdrawError('');
                }}
                placeholder="e.g. 500.00"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 tabular-nums focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20 disabled:opacity-60"
              />
              {withdrawError && <p className="mt-1 text-xs text-rose-600">{withdrawError}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {[250, 500, 1000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setWithdrawAmount(String(preset));
                    setWithdrawError('');
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-brand-300 hover:bg-indigo-50 disabled:opacity-50"
                >
                  ₹{preset.toLocaleString('en-IN')}
                </button>
              ))}
              {maxAvailableWithdraw !== null && maxAvailableWithdraw !== undefined && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setWithdrawAmount(Number(maxAvailableWithdraw).toFixed(2));
                    setWithdrawError('');
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-brand-300 hover:bg-indigo-50 disabled:opacity-50"
                >
                  {hasAvailableData ? 'Max Available' : 'Full Balance'}
                </button>
              )}
            </div>
            <Button
              type="submit"
              variant="navy"
              icon={ArrowUpRight}
              disabled={isBusy || (!isDemoMode && !isOnline)}
              className="w-full"
            >
              Review &amp; Withdraw
            </Button>
          </form>
        </Card>
      </div>

      {/* Wallet Ledger */}
      <Card>
        <CardHeader
          title="Wallet Transaction History"
          subtitle="Loads, withdrawals, and offline wallet transactions"
          action={isDemoMode ? <DemoBadge /> : <Badge tone="success" dot>Live</Badge>}
        />
        {ledger.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title="No wallet entries"
            description="Wallet loads, withdrawals, and settlements will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium tracking-wider text-slate-500 uppercase">
                  <th className="py-2.5 pr-4">Reference</th>
                  <th className="py-2.5 pr-4">Type</th>
                  <th className="py-2.5 pr-4">Description</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4">Timestamp</th>
                  <th className="py-2.5 pr-4 text-right">Amount</th>
                  <th className="py-2.5 text-right">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledger.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-mono text-slate-600">{row.id}</td>
                    <td className="py-3 pr-4">
                      <Badge
                        tone={
                          row.type === 'LOAD'
                            ? 'success'
                            : row.type === 'WITHDRAW'
                              ? 'info'
                              : 'neutral'
                        }
                      >
                        {row.type}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4 text-slate-800">{row.description}</td>
                    <td className="py-3 pr-4">
                      <Badge
                        tone={
                          row.status === 'SUCCESS' || row.status === 'SETTLED' || row.status === 'COMPLETED'
                            ? 'success'
                            : row.status === 'FAILED'
                              ? 'danger'
                              : 'warning'
                        }
                      >
                        {row.status || 'Unknown'}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4 text-slate-500">{formatDateTime(row.createdAt)}</td>
                    <td
                      className={`tabular-nums py-3 pr-4 text-right font-semibold ${
                        row.direction === 'CREDIT' ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {row.direction === 'CREDIT' ? '+' : '−'}
                      {formatCurrency(row.amount)}
                    </td>
                    <td className="tabular-nums py-3 text-right text-slate-500">
                      {row.balanceAfter !== null && row.balanceAfter !== undefined
                        ? formatCurrency(row.balanceAfter)
                        : 'Not available'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Confirmation Dialog for Financial Operations */}
      <ConfirmDialog
        open={Boolean(pendingAction)}
        onClose={() => {
          if (!isBusy) setPendingAction(null);
        }}
        onConfirm={handleConfirmOperation}
        loading={isBusy}
        title={pendingAction?.type === 'LOAD' ? 'Confirm Wallet Load' : 'Confirm Wallet Withdrawal'}
        message={
          pendingAction?.type === 'LOAD'
            ? isDemoMode
              ? 'This transfers simulated funds from your main account into your offline wallet.'
              : 'This transfers funds from your main account into your offline wallet using an idempotent backend request.'
            : isDemoMode
              ? 'This returns available offline wallet funds back to your main account.'
              : 'This returns offline wallet funds back to your main account. Backend reserves and limits will be enforced.'
        }
        details={
          pendingAction
            ? [
                {
                  label: 'Operation',
                  value:
                    pendingAction.type === 'LOAD'
                      ? 'Load Offline Wallet'
                      : 'Withdraw to Main Account',
                },
                { label: 'Amount', value: formatCurrency(pendingAction.amount) },
                {
                  label: 'Projected Wallet Balance',
                  value: formatCurrency(
                    pendingAction.type === 'LOAD'
                      ? walletSummary.walletBalance + pendingAction.amount
                      : walletSummary.walletBalance - pendingAction.amount
                  ),
                },
                {
                  label: 'Mode',
                  value: isDemoMode ? 'Demonstration Mode (Local)' : 'Live Backend API',
                },
              ]
            : []
        }
        confirmLabel={pendingAction?.type === 'LOAD' ? 'Confirm Load' : 'Confirm Withdrawal'}
      />
    </div>
  );
}
