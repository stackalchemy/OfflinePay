import { generateUniqueId, generateIdempotencyKey } from '../utils/crypto';
import { getUpiHandle } from '../utils/formatters';

/**
 * Clearly isolated Mock & Simulation Service.
 *
 * Why this exists:
 * Inspected Spring Boot backend (com.OfflinPay.Controller.UserController) currently exposes:
 *   - POST /api/v1/users  (User registration)
 * Login, Wallet Balance, Online Payments, Transaction History, and Offline Sync endpoints
 * are NOT implemented in the backend yet. This mock service enables full frontend demonstration
 * while keeping simulated state strictly separated from real backend API calls.
 */

const MOCK_USERS_KEY = 'offlinepay_mock_users_v1';
const MOCK_TXNS_KEY = 'offlinepay_mock_txns_v1';
const MOCK_WALLET_KEY = 'offlinepay_mock_wallet_v1';
const PROCESSED_IDEMP_KEY = 'offlinepay_mock_processed_keys_v1';

const DEFAULT_DEMO_USER = {
  id: 1001,
  fullName: 'Aarav Sharma',
  email: 'aarav.sharma@offlinepay.dev',
  phoneNumber: '9876543210',
  status: 'SUCCESS',
  createdAt: '2026-12-01T09:30:00',
  source: 'SIMULATED_DEMO',
};

const SEED_TRANSACTIONS = [
  {
    id: 'TXN-9F2A1C08',
    clientTxnId: 'TXN-9F2A1C08',
    idempotencyKey: 'seed-idemp-001',
    type: 'DEBIT',
    channel: 'ONLINE',
    senderPhone: '9876543210',
    senderName: 'Aarav Sharma',
    receiver: '9820112233',
    receiverName: 'Priya Nair',
    receiverHandle: '9820112233@offlinepay',
    amount: 1250.0,
    note: 'Dinner split at Indiranagar',
    status: 'SUCCESS',
    syncState: 'CONFIRMED',
    createdAt: '2026-12-08T11:20:00Z',
    settledAt: '2026-12-08T11:20:02Z',
    isSimulated: true,
  },
  {
    id: 'TXN-7E4B8D19',
    clientTxnId: 'TXN-7E4B8D19',
    idempotencyKey: 'seed-idemp-002',
    type: 'CREDIT',
    channel: 'ONLINE',
    senderPhone: '9765432109',
    senderName: 'Rohan Mehta',
    receiver: '9876543210',
    receiverName: 'Aarav Sharma',
    receiverHandle: '9876543210@offlinepay',
    amount: 3400.0,
    note: 'Project freelance milestone',
    status: 'SUCCESS',
    syncState: 'CONFIRMED',
    createdAt: '2026-12-07T16:45:00Z',
    settledAt: '2026-12-07T16:45:01Z',
    isSimulated: true,
  },
  {
    id: 'TXN-4A119C77',
    clientTxnId: 'TXN-4A119C77',
    idempotencyKey: 'seed-idemp-003',
    type: 'DEBIT',
    channel: 'OFFLINE_SYNC',
    senderPhone: '9876543210',
    senderName: 'Aarav Sharma',
    receiver: '9123456780',
    receiverName: 'Metro Transit Card',
    receiverHandle: 'metro@offlinepay',
    amount: 240.0,
    note: 'Metro pass top-up (offline queue)',
    status: 'PENDING',
    syncState: 'PENDING_VERIFICATION',
    createdAt: '2026-12-07T08:12:00Z',
    settledAt: null,
    isSimulated: true,
  },
  {
    id: 'TXN-2C88D301',
    clientTxnId: 'TXN-2C88D301',
    idempotencyKey: 'seed-idemp-004',
    type: 'DEBIT',
    channel: 'ONLINE',
    senderPhone: '9876543210',
    senderName: 'Aarav Sharma',
    receiver: '9988776655',
    receiverName: 'FreshMart Groceries',
    receiverHandle: 'freshmart@offlinepay',
    amount: 890.5,
    note: 'Weekly essentials',
    status: 'FAILED',
    syncState: 'REJECTED',
    failureReason: 'Simulated gateway timeout during verification.',
    createdAt: '2026-12-06T19:05:00Z',
    settledAt: null,
    isSimulated: true,
  },
];

function delay(ms = 450) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function ensureInitialized() {
  const users = readJson(MOCK_USERS_KEY, null);
  if (!users) {
    writeJson(MOCK_USERS_KEY, [DEFAULT_DEMO_USER]);
  }
  const txns = readJson(MOCK_TXNS_KEY, null);
  if (!txns) {
    writeJson(MOCK_TXNS_KEY, SEED_TRANSACTIONS);
  }
  const wallet = readJson(MOCK_WALLET_KEY, null);
  if (!wallet) {
    writeJson(MOCK_WALLET_KEY, {
      balance: 18450.0,
      offlineReserveLimit: 5000.0,
      currency: 'INR',
      isSimulated: true,
    });
  }
}

export const mockService = {
  getDemoCredentialsHint() {
    return {
      identifier: DEFAULT_DEMO_USER.email,
      phone: DEFAULT_DEMO_USER.phoneNumber,
      note: 'Simulated demo login (backend has no /login endpoint yet).',
    };
  },

  async registerUser(userCreateRequest) {
    await delay(500);
    ensureInitialized();
    const users = readJson(MOCK_USERS_KEY, []);

    if (users.some((u) => u.email.toLowerCase() === userCreateRequest.email.toLowerCase())) {
      const err = new Error(`email ${userCreateRequest.email} already existed`);
      err.status = 409;
      throw err;
    }
    if (users.some((u) => u.phoneNumber === userCreateRequest.phoneNumber)) {
      const err = new Error(`Phone Number ${userCreateRequest.phoneNumber} already existed`);
      err.status = 409;
      throw err;
    }

    const newUser = {
      id: Date.now(),
      fullName: userCreateRequest.fullName.trim(),
      email: userCreateRequest.email.trim(),
      phoneNumber: userCreateRequest.phoneNumber.trim(),
      status: 'PENDING', // Matches Spring Boot UserService default UserStatus.PENDING
      createdAt: new Date().toISOString(),
      source: 'SIMULATED_FALLBACK',
    };
    users.push(newUser);
    writeJson(MOCK_USERS_KEY, users);
    return newUser;
  },

  async loginUser({ identifier, password }) {
    await delay(450);
    ensureInitialized();
    if (!password || password.length < 6) {
      throw new Error('Invalid credentials.');
    }

    const users = readJson(MOCK_USERS_KEY, [DEFAULT_DEMO_USER]);
    const cleanId = identifier.trim().toLowerCase();
    let user = users.find(
      (u) => u.email.toLowerCase() === cleanId || u.phoneNumber === cleanId
    );

    // Allow logging in with any newly registered backend/demo user profile if known locally,
    // or match the built-in demo user.
    if (!user) {
      if (cleanId === DEFAULT_DEMO_USER.email || cleanId === DEFAULT_DEMO_USER.phoneNumber) {
        user = DEFAULT_DEMO_USER;
      } else {
        throw new Error(
          'User not found in local demo directory. Register an account first or use the demo account (aarav.sharma@offlinepay.dev).'
        );
      }
    }

    return {
      user,
      token: `sim-jwt-${generateUniqueId('TOK').toLowerCase()}`,
      isSimulatedAuth: true,
    };
  },

  async getWalletSummary() {
    await delay(180);
    ensureInitialized();
    return readJson(MOCK_WALLET_KEY, {
      balance: 18450.0,
      offlineReserveLimit: 5000.0,
      currency: 'INR',
      isSimulated: true,
    });
  },

  async getTransactions() {
    await delay(220);
    ensureInitialized();
    const txns = readJson(MOCK_TXNS_KEY, []);
    return txns.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },

  async initiateOnlinePayment({ sender, receiver, receiverName, amount, note, idempotencyKey }) {
    await delay(650);
    ensureInitialized();

    const key = idempotencyKey || generateIdempotencyKey();
    const processed = readJson(PROCESSED_IDEMP_KEY, {});
    if (processed[key]) {
      return processed[key];
    }

    const wallet = readJson(MOCK_WALLET_KEY, { balance: 18450.0, offlineReserveLimit: 5000.0 });
    const numericAmount = Number(Number(amount).toFixed(2));

    if (numericAmount > wallet.balance) {
      const failedTxn = {
        id: generateUniqueId('TXN'),
        clientTxnId: generateUniqueId('TXN'),
        idempotencyKey: key,
        type: 'DEBIT',
        channel: 'ONLINE',
        senderPhone: sender.phoneNumber,
        senderName: sender.fullName,
        receiver,
        receiverName: receiverName || receiver,
        receiverHandle: getUpiHandle(receiver),
        amount: numericAmount,
        note: note || 'Simulated payment',
        status: 'FAILED',
        syncState: 'REJECTED',
        failureReason: 'Insufficient simulated wallet balance.',
        createdAt: new Date().toISOString(),
        settledAt: null,
        isSimulated: true,
      };
      const txns = readJson(MOCK_TXNS_KEY, []);
      writeJson(MOCK_TXNS_KEY, [failedTxn, ...txns]);
      processed[key] = failedTxn;
      writeJson(PROCESSED_IDEMP_KEY, processed);
      return failedTxn;
    }

    wallet.balance = Number((wallet.balance - numericAmount).toFixed(2));
    writeJson(MOCK_WALLET_KEY, wallet);

    const successTxn = {
      id: generateUniqueId('TXN'),
      clientTxnId: generateUniqueId('TXN'),
      idempotencyKey: key,
      type: 'DEBIT',
      channel: 'ONLINE',
      senderPhone: sender.phoneNumber,
      senderName: sender.fullName,
      receiver,
      receiverName: receiverName || receiver,
      receiverHandle: getUpiHandle(receiver),
      amount: numericAmount,
      note: note || 'Online simulated payment',
      status: 'SUCCESS',
      syncState: 'CONFIRMED',
      createdAt: new Date().toISOString(),
      settledAt: new Date().toISOString(),
      isSimulated: true,
    };

    const txns = readJson(MOCK_TXNS_KEY, []);
    writeJson(MOCK_TXNS_KEY, [successTxn, ...txns]);
    processed[key] = successTxn;
    writeJson(PROCESSED_IDEMP_KEY, processed);
    return successTxn;
  },

  /**
   * Simulates backend verification & idempotent settlement for an offline-queued payment.
   * Ensures duplicate idempotencyKey submissions return the original server outcome without double-debiting.
   */
  async syncOfflinePayment(queuedItem, { simulateFailure = false } = {}) {
    await delay(550);
    ensureInitialized();

    const processed = readJson(PROCESSED_IDEMP_KEY, {});
    if (processed[queuedItem.idempotencyKey]) {
      return {
        ...processed[queuedItem.idempotencyKey],
        deduplicated: true,
      };
    }

    if (simulateFailure) {
      throw new Error('Simulated backend verification failure (503 Service Unavailable).');
    }

    const wallet = readJson(MOCK_WALLET_KEY, { balance: 18450.0, offlineReserveLimit: 5000.0 });
    const amount = Number(queuedItem.amount);

    let settledStatus = 'SUCCESS';
    let failureReason = null;

    if (amount > wallet.balance) {
      settledStatus = 'FAILED';
      failureReason = 'Insufficient simulated wallet balance during offline reconciliation.';
    } else {
      wallet.balance = Number((wallet.balance - amount).toFixed(2));
      writeJson(MOCK_WALLET_KEY, wallet);
    }

    const serverTxn = {
      id: generateUniqueId('SRV'),
      clientTxnId: queuedItem.clientTxnId,
      idempotencyKey: queuedItem.idempotencyKey,
      payloadDigest: queuedItem.payloadDigest,
      type: 'DEBIT',
      channel: 'OFFLINE_SYNC',
      senderPhone: queuedItem.senderPhone,
      senderName: queuedItem.senderName,
      receiver: queuedItem.receiver,
      receiverName: queuedItem.receiverName || queuedItem.receiver,
      receiverHandle: getUpiHandle(queuedItem.receiver),
      amount,
      note: queuedItem.note || 'Offline queued payment',
      status: settledStatus,
      syncState: settledStatus === 'SUCCESS' ? 'CONFIRMED' : 'REJECTED',
      failureReason,
      createdAt: queuedItem.createdAt,
      settledAt: settledStatus === 'SUCCESS' ? new Date().toISOString() : null,
      isSimulated: true,
    };

    const txns = readJson(MOCK_TXNS_KEY, []);
    writeJson(MOCK_TXNS_KEY, [serverTxn, ...txns]);
    processed[queuedItem.idempotencyKey] = serverTxn;
    writeJson(PROCESSED_IDEMP_KEY, processed);

    return { ...serverTxn, deduplicated: false };
  },

  registerLocalProfileMirror(user) {
    ensureInitialized();
    const users = readJson(MOCK_USERS_KEY, []);
    const exists = users.some(
      (u) => u.email.toLowerCase() === user.email.toLowerCase() || u.phoneNumber === user.phoneNumber
    );
    if (!exists) {
      users.push({ ...user, source: 'BACKEND_REGISTERED' });
      writeJson(MOCK_USERS_KEY, users);
    }
  },
};
