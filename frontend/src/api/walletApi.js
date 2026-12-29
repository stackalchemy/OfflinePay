import { axiosClient, withIdempotencyKey } from './axiosClient';

/**
 * Offline Wallet API — Confirmed Spring Boot Endpoints
 *
 * Base path: /offline-wallet (under VITE_API_BASE_URL, e.g. http://localhost:8080/api/v1)
 * - POST /offline-wallet               -> OfflineWalletResponseDTO (201)
 * - GET  /offline-wallet               -> OfflineWalletResponseDTO (200 | 404 if not created)
 * - POST /offline-wallet/load          -> Header: Idempotency-Key, Body: { amount } -> OfflineWalletTransactionResponseDTO (201)
 * - POST /offline-wallet/withdraw      -> Header: Idempotency-Key, Body: { amount } -> OfflineWalletTransactionResponseDTO (201)
 * - GET  /offline-wallet/transactions  -> List<OfflineWalletTransactionResponseDTO> (200)
 * - GET  /offline-wallet/limits        -> OfflineWalletLimitResponseDTO (200)
 * - PUT  /offline-wallet/limits        -> Body: { maxBalance, maxTransactionAmount } -> OfflineWalletLimitResponseDTO (200)
 */
export const WALLET_API_STATUS = {
  confirmed: true,
  note: 'Integrated with /api/v1/offline-wallet endpoints.',
};

function toFiniteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function normalizeWalletDto(data) {
  if (!data || typeof data !== 'object') {
    throw {
      status: 500,
      message: 'Backend returned an invalid offline wallet response.',
      fieldErrors: {},
      isNetworkError: false,
      isUnauthorized: false,
    };
  }
  return {
    walletId: data.walletId ?? null,
    balance: toFiniteNumber(data.balance),
    reservedBalance: toFiniteNumber(data.reservedBalance),
    availableBalance: toFiniteNumber(data.availableBalance),
    status: data.status ?? null,
    createdAt: data.createdAt ?? null,
  };
}

function normalizeLimitsDto(data) {
  if (!data || typeof data !== 'object') return null;
  return {
    currentBalance: toFiniteNumber(data.currentBalance),
    maxBalance: toFiniteNumber(data.maxBalance),
    maxTransactionAmount: toFiniteNumber(data.maxTransactionAmount),
  };
}

function normalizeTransactionDto(data) {
  return {
    transactionId: data?.transactionId ?? null,
    reference: data?.reference ?? null,
    transactionType: data?.transactionType ?? null,
    amount: toFiniteNumber(data?.amount),
    status: data?.status ?? null,
    createdAt: data?.createdAt ?? null,
  };
}

export const walletApi = {
  async createWallet() {
    const response = await axiosClient.post('/offline-wallet');
    return normalizeWalletDto(response.data);
  },

  async getWalletSummary() {
    const response = await axiosClient.get('/offline-wallet');
    return normalizeWalletDto(response.data);
  },

  async getWalletLimits() {
    const response = await axiosClient.get('/offline-wallet/limits');
    return normalizeLimitsDto(response.data);
  },

  async updateWalletLimits({ maxBalance, maxTransactionAmount }) {
    const response = await axiosClient.put('/offline-wallet/limits', {
      maxBalance: Number(maxBalance).toFixed(2),
      maxTransactionAmount: Number(maxTransactionAmount).toFixed(2),
    });
    return normalizeLimitsDto(response.data);
  },

  async loadWallet({ amount, idempotencyKey }) {
    const response = await axiosClient.post(
      '/offline-wallet/load',
      { amount: Number(amount).toFixed(2) },
      withIdempotencyKey(idempotencyKey)
    );
    return normalizeTransactionDto(response.data);
  },

  async withdrawWallet({ amount, idempotencyKey }) {
    const response = await axiosClient.post(
      '/offline-wallet/withdraw',
      { amount: Number(amount).toFixed(2) },
      withIdempotencyKey(idempotencyKey)
    );
    return normalizeTransactionDto(response.data);
  },

  async getWalletTransactions() {
    const response = await axiosClient.get('/offline-wallet/transactions');
    const items = Array.isArray(response.data) ? response.data : [];
    return items.map(normalizeTransactionDto);
  },
};
