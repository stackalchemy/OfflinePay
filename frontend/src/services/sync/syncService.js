import { paymentApi } from '../../api/paymentApi';
import { addSyncHistoryEntry, updatePendingPayment } from '../indexeddb/offlineDb';

// Single-flight mutex so concurrent manual sync clicks cannot race
let syncInFlight = false;

/**
 * Explicit manual synchronization service.
 *
 * CRITICAL RULES:
 * - Never automatically settle payments merely because internet connectivity returns.
 * - Never resubmit a payment already confirmed as SETTLED.
 * - Never mark a payment SETTLED based solely on HTTP 200 — require response.status === 'SUCCESS'.
 * - Preserve rejected and failed records locally (never delete them).
 * - Keep retries idempotent using the original packet.paymentId.
 */
/**
 * Only incoming RECEIVED packets in PENDING state may be submitted to
 * POST /offline-payments/sync (which enforces authenticated receiver ownership).
 * Outgoing SENT packets must NEVER be submitted by the sender.
 */
export function isSyncEligiblePayment(payment) {
  if (!payment || payment.status !== 'PENDING') return false;
  return payment.direction === 'RECEIVED';
}

export const syncService = {
  isSyncing() {
    return syncInFlight;
  },

  async syncPendingPayments({ payments, isOnline, isDemoMode, onDemoSettle }) {
    if (!isOnline) {
      throw new Error('Cannot synchronize while offline. Restore connectivity and retry.');
    }
    if (syncInFlight) {
      throw new Error('Synchronization is already in progress.');
    }

    const allPending = (payments || []).filter((p) => p.status === 'PENDING');
    const targets = allPending.filter(isSyncEligiblePayment);
    const skippedOutgoing = allPending.length - targets.length;

    if (targets.length === 0) {
      return {
        attempted: 0,
        settled: 0,
        rejected: 0,
        failed: 0,
        skippedOutgoing,
        message:
          skippedOutgoing > 0
            ? `${skippedOutgoing} outgoing SENT packet(s) skipped — only the receiver can settle them.`
            : 'No incoming pending payments to synchronize.',
      };
    }

    syncInFlight = true;
    let settled = 0;
    let rejected = 0;
    let failed = 0;
    let lastError = null;

    try {
      for (const payment of targets) {
        try {
          if (isDemoMode) {
            await new Promise((resolve) => setTimeout(resolve, 350));
            const settledAt = Date.now();
            await updatePendingPayment(payment.paymentId, {
              status: 'SETTLED',
              syncStatus: 'SETTLED',
              settledAt,
              settlementSource: 'DEMO_SIMULATION',
            });
            await addSyncHistoryEntry({
              syncEventId: `SYNC-${crypto.randomUUID()}`,
              paymentId: payment.paymentId,
              outcome: 'SETTLED_DEMO',
              syncedAt: settledAt,
              message: 'Settled in Demonstration Mode (not sent to backend).',
            });
            if (onDemoSettle) {
              await onDemoSettle(payment);
            }
            settled += 1;
          } else {
            // Real backend settlement — requires explicit TransactionStatus.SUCCESS
            const response = await paymentApi.syncPaymentPacket(payment);
            const serverStatus = String(response?.status || '').toUpperCase();
            const now = Date.now();

            if (serverStatus === 'SUCCESS') {
              await updatePendingPayment(payment.paymentId, {
                status: 'SETTLED',
                syncStatus: 'SETTLED',
                transactionReference: response.transactionReference,
                settledAt: now,
                settlementMessage: response.message || 'Settled by backend.',
                settlementSource: 'BACKEND',
                lastSyncError: null,
              });
              await addSyncHistoryEntry({
                syncEventId: `SYNC-${crypto.randomUUID()}`,
                paymentId: payment.paymentId,
                transactionReference: response.transactionReference,
                outcome: 'SUCCESS',
                syncedAt: now,
                message: response.message || 'Settled by backend.',
              });
              settled += 1;
            } else if (serverStatus === 'FAILED' || serverStatus === 'REJECTED') {
              // Preserve local record — never delete rejected/failed payments
              const reason = response?.message || `Backend returned status ${serverStatus}.`;
              await updatePendingPayment(payment.paymentId, {
                status: 'REJECTED',
                syncStatus: 'FAILED',
                transactionReference: response?.transactionReference ?? null,
                rejectionReason: reason,
                lastSyncError: reason,
                settlementSource: 'BACKEND',
              });
              await addSyncHistoryEntry({
                syncEventId: `SYNC-${crypto.randomUUID()}`,
                paymentId: payment.paymentId,
                transactionReference: response?.transactionReference ?? null,
                outcome: serverStatus,
                syncedAt: now,
                message: reason,
              });
              rejected += 1;
              lastError = reason;
            } else {
              // Ambiguous/non-SUCCESS status: keep PENDING so it is never falsely marked settled
              const msg =
                response?.message ||
                `Backend returned unexpected status "${response?.status || 'UNKNOWN'}". Payment remains PENDING.`;
              await updatePendingPayment(payment.paymentId, {
                status: 'PENDING',
                syncStatus: 'PENDING_SYNC',
                lastSyncError: msg,
              });
              await addSyncHistoryEntry({
                syncEventId: `SYNC-${crypto.randomUUID()}`,
                paymentId: payment.paymentId,
                outcome: 'UNCONFIRMED',
                syncedAt: now,
                message: msg,
              });
              failed += 1;
              lastError = msg;
            }
          }
        } catch (err) {
          // Keep original record PENDING for idempotent retry using the same paymentId
          const errMsg = err?.message || 'Synchronization request failed.';
          await updatePendingPayment(payment.paymentId, {
            status: 'PENDING',
            syncStatus: 'PENDING_SYNC',
            lastSyncError: errMsg,
          }).catch(() => {});
          await addSyncHistoryEntry({
            syncEventId: `SYNC-${crypto.randomUUID()}`,
            paymentId: payment.paymentId,
            outcome: 'SYNC_ERROR',
            syncedAt: Date.now(),
            message: errMsg,
          });
          failed += 1;
          lastError = errMsg;
        }
      }

      return {
        attempted: targets.length,
        settled,
        rejected,
        failed,
        skippedOutgoing,
        lastError,
      };
    } finally {
      syncInFlight = false;
    }
  },

  /**
   * Reconciles locally persisted outgoing SENT packets against confirmed
   * backend settled transactions (matched strictly by original paymentId).
   * - Never alters financial balances locally.
   * - Never deletes pending or rejected records.
   * - Preserves original signed packet verbatim.
   * - Only transitions records whose backend status is explicitly SUCCESS.
   */
  async reconcileOutgoingPayments({ localPayments, backendTransactions }) {
    const settledByPaymentId = new Map();
    for (const tx of backendTransactions || []) {
      const serverPaymentId = tx?.paymentId || tx?.idempotencyKey;
      const isSuccess = String(tx?.status || '').toUpperCase() === 'SUCCESS';
      if (serverPaymentId && isSuccess) {
        settledByPaymentId.set(String(serverPaymentId), tx);
      }
    }

    if (settledByPaymentId.size === 0) {
      return { reconciled: 0, matchedIds: [] };
    }

    let reconciled = 0;
    const matchedIds = [];

    for (const local of localPayments || []) {
      if (local?.status !== 'PENDING' || local?.direction !== 'SENT') continue;
      if (!local.paymentId) continue;

      const match = settledByPaymentId.get(String(local.paymentId));
      if (!match) continue;

      await updatePendingPayment(local.paymentId, {
        status: 'SETTLED',
        syncStatus: 'SETTLED',
        transactionReference: match.transactionReference ?? local.transactionReference ?? null,
        settledAt: match.completedAt || Date.now(),
        settlementSource: 'BACKEND_RECONCILED',
        lastSyncError: null,
      });

      await addSyncHistoryEntry({
        syncEventId: `RECON-${crypto.randomUUID()}`,
        paymentId: local.paymentId,
        transactionReference: match.transactionReference ?? null,
        outcome: 'RECONCILED_SUCCESS',
        syncedAt: Date.now(),
        message: 'Outgoing payment confirmed settled via GET /api/v1/payments/me.',
      });

      reconciled += 1;
      matchedIds.push(local.paymentId);
    }

    return { reconciled, matchedIds };
  },
};
