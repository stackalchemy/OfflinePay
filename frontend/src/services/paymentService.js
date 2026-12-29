import { generateUniqueId, generateIdempotencyKey, sha256Hex } from '../utils/crypto';
import { getUpiHandle } from '../utils/formatters';
import { mockService } from './mockService';
import {
  enqueueOfflinePayment,
  getAllOfflineQueueItems,
  updateOfflineQueueItem,
  recordSyncHistory,
  getSyncHistory,
  clearSyncedQueueItems,
} from './offlineDb';

// In-memory lock to guarantee duplicate sync triggers cannot run concurrently
let syncInFlight = false;

export const paymentService = {
  /**
   * Online payment initiation (delegates to isolated mockService because
   * Spring Boot PaymentController is not implemented yet).
   */
  async sendOnlinePayment({ sender, receiver, receiverName, amount, note }) {
    const idempotencyKey = generateIdempotencyKey();
    return mockService.initiateOnlinePayment({
      sender,
      receiver,
      receiverName,
      amount,
      note,
      idempotencyKey,
    });
  },

  /**
   * Queues an offline payment into IndexedDB with a Web Crypto SHA-256 integrity digest
   * and UUID idempotency key. Remains PENDING until backend synchronization verifies it.
   */
  async queueOfflinePayment({ sender, receiver, receiverName, amount, note }) {
    const clientTxnId = generateUniqueId('OFF');
    const idempotencyKey = generateIdempotencyKey();
    const createdAt = new Date().toISOString();
    const numericAmount = Number(Number(amount).toFixed(2));

    const envelope = {
      clientTxnId,
      idempotencyKey,
      senderId: sender.id,
      senderPhone: sender.phoneNumber,
      senderName: sender.fullName,
      receiver: receiver.trim(),
      receiverName: (receiverName || receiver).trim(),
      receiverHandle: getUpiHandle(receiver.trim()),
      amount: numericAmount,
      currency: 'INR',
      note: (note || '').trim(),
      createdAt,
    };

    const payloadDigest = await sha256Hex(envelope);

    const result = await enqueueOfflinePayment({
      ...envelope,
      userId: sender.id,
      type: 'DEBIT',
      channel: 'OFFLINE_QUEUE',
      payloadDigest,
      isSimulated: true,
    });

    return result.record;
  },

  async listOfflineQueue(userId = null) {
    return getAllOfflineQueueItems(userId);
  },

  async listSyncHistory() {
    return getSyncHistory();
  },

  async clearSyncedHistory() {
    return clearSyncedQueueItems();
  },

  /**
   * Synchronizes all LOCAL_QUEUED or FAILED_SYNC items in IndexedDB.
   * Enforces:
   * - Online connectivity check
   * - Single-flight mutex (`syncInFlight`)
   * - Per-item idempotencyKey deduplication
   * - Integrity digest verification before submission
   */
  async synchronizePendingPayments({
    isOnline,
    userId = null,
    simulateFailure = false,
    onProgress = () => {},
  }) {
    if (!isOnline) {
      throw new Error('Cannot synchronize while offline. Restore connectivity first.');
    }
    if (syncInFlight) {
      throw new Error('Synchronization is already in progress.');
    }

    syncInFlight = true;
    const summary = { total: 0, succeeded: 0, failed: 0, deduplicated: 0, results: [] };

    try {
      const queue = await getAllOfflineQueueItems(userId);
      const pendingItems = queue.filter(
        (item) => item.syncState === 'LOCAL_QUEUED' || item.syncState === 'FAILED_SYNC'
      );

      summary.total = pendingItems.length;
      if (pendingItems.length === 0) {
        return summary;
      }

      for (let i = 0; i < pendingItems.length; i += 1) {
        const item = pendingItems[i];
        onProgress({
          current: i + 1,
          total: pendingItems.length,
          currentTxnId: item.clientTxnId,
        });

        await updateOfflineQueueItem(item.clientTxnId, {
          syncState: 'SYNCING',
          lastSyncAttemptAt: new Date().toISOString(),
        });

        try {
          // Verify client-side payload integrity using Web Crypto before sync
          const recomputedDigest = await sha256Hex({
            clientTxnId: item.clientTxnId,
            idempotencyKey: item.idempotencyKey,
            senderId: item.senderId,
            senderPhone: item.senderPhone,
            senderName: item.senderName,
            receiver: item.receiver,
            receiverName: item.receiverName,
            receiverHandle: item.receiverHandle,
            amount: item.amount,
            currency: item.currency,
            note: item.note,
            createdAt: item.createdAt,
          });

          if (recomputedDigest !== item.payloadDigest) {
            throw new Error('Local payload integrity check failed (SHA-256 mismatch).');
          }

          const serverOutcome = await mockService.syncOfflinePayment(item, { simulateFailure });

          const updated = await updateOfflineQueueItem(item.clientTxnId, {
            syncState: 'SYNCED',
            status: serverOutcome.status, // Backend-verified status (SUCCESS or FAILED)
            serverTxnId: serverOutcome.id,
            settledAt: serverOutcome.settledAt,
            syncAttempts: (item.syncAttempts || 0) + 1,
            lastSyncError: serverOutcome.failureReason || null,
          });

          await recordSyncHistory({
            syncEventId: generateUniqueId('SYNC'),
            clientTxnId: item.clientTxnId,
            serverTxnId: serverOutcome.id,
            idempotencyKey: item.idempotencyKey,
            amount: item.amount,
            receiver: item.receiver,
            outcome: serverOutcome.status,
            deduplicated: Boolean(serverOutcome.deduplicated),
            syncedAt: new Date().toISOString(),
            message: serverOutcome.deduplicated
              ? 'Idempotency key already settled — duplicate prevented.'
              : serverOutcome.failureReason || 'Verified and settled by simulated backend.',
          });

          if (serverOutcome.status === 'SUCCESS') {
            summary.succeeded += 1;
          } else {
            summary.failed += 1;
          }
          if (serverOutcome.deduplicated) {
            summary.deduplicated += 1;
          }
          summary.results.push(updated);
        } catch (err) {
          const message = err?.message || 'Synchronization failed.';
          const updated = await updateOfflineQueueItem(item.clientTxnId, {
            syncState: 'FAILED_SYNC',
            status: 'PENDING', // Remains PENDING because backend did not verify it
            syncAttempts: (item.syncAttempts || 0) + 1,
            lastSyncError: message,
          });

          await recordSyncHistory({
            syncEventId: generateUniqueId('SYNC'),
            clientTxnId: item.clientTxnId,
            serverTxnId: null,
            idempotencyKey: item.idempotencyKey,
            amount: item.amount,
            receiver: item.receiver,
            outcome: 'SYNC_ERROR',
            deduplicated: false,
            syncedAt: new Date().toISOString(),
            message,
          });

          summary.failed += 1;
          summary.results.push(updated);
        }
      }

      return summary;
    } finally {
      syncInFlight = false;
    }
  },
};
