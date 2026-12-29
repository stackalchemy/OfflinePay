import { mockService } from './mockService';
import { getAllOfflineQueueItems } from './offlineDb';

export const transactionService = {
  async getWalletSummary() {
    return mockService.getWalletSummary();
  },

  /**
   * Returns unified transactions combining:
   * 1. Simulated backend transactions (mockService)
   * 2. Locally queued / unsynced IndexedDB transactions (clearly flagged isLocalOnly)
   */
  async getAllTransactions(userId = null) {
    const [backendTxns, offlineQueue] = await Promise.all([
      mockService.getTransactions(),
      getAllOfflineQueueItems(userId),
    ]);

    const unsyncedLocal = offlineQueue
      .filter((item) => item.syncState !== 'SYNCED')
      .map((item) => ({
        ...item,
        id: item.clientTxnId,
        isLocalOnly: true,
      }));

    const combined = [...unsyncedLocal, ...backendTxns];
    combined.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return combined;
  },
};
