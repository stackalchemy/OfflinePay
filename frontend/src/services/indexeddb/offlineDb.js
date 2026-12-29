/**
 * OfflinePay IndexedDB Persistence Layer
 *
 * Preserves full backward compatibility with OfflinePayDB v3 object stores:
 * - deviceKeys        (keyPath: "id")               — non-extractable CryptoKey pairs & registered device info
 * - pendingPayments   (keyPath: "paymentId")        — locally verified, pending sync payments
 * - senderPublicKeys  (keyPath: "deviceIdentifier") — cached ACTIVE sender public keys (JWK string)
 *
 * Adds v4 stores for offline-first wallet, authorization, rejected log & sync audit:
 * - walletState       (keyPath: "id")
 * - walletLedger      (keyPath: "id")
 * - authorizations    (keyPath: "authorizationId")
 * - rejectedPayments  (keyPath: "paymentId")
 * - demoDevices       (keyPath: "deviceIdentifier")
 * - syncHistory       (keyPath: "syncEventId")
 */

const DB_NAME = 'OfflinePayDB';
const DB_VERSION = 4;

const DEVICE_STORE = 'deviceKeys';
const PAYMENT_STORE = 'pendingPayments';
const PUBLIC_KEY_STORE = 'senderPublicKeys';
const WALLET_STATE_STORE = 'walletState';
const WALLET_LEDGER_STORE = 'walletLedger';
const AUTH_STORE = 'authorizations';
const REJECTED_STORE = 'rejectedPayments';
const DEMO_DEVICES_STORE = 'demoDevices';
const SYNC_HISTORY_STORE = 'syncHistory';

function getStorageError(error, fallbackMessage) {
  if (error?.name === 'ConstraintError') {
    const err = new Error('A record with this key already exists in local storage.');
    err.name = 'ConstraintError';
    err.code = 'CONSTRAINT_ERROR';
    return err;
  }
  if (error?.name === 'QuotaExceededError') {
    return new Error('Browser storage is full. Free storage space and try again.');
  }
  if (error?.name === 'SecurityError') {
    return new Error('Browser storage is blocked by privacy or security settings.');
  }
  if (error?.name === 'InvalidStateError') {
    return new Error('Offline storage is unavailable. Reload OfflinePay and try again.');
  }
  if (error?.name === 'NotAllowedError') {
    return new Error('Permission to access browser storage was denied.');
  }
  return new Error(error?.message || fallbackMessage);
}

function createTypedError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

function arePacketsIdentical(existing, incoming) {
  if (!existing || !incoming) return false;
  return (
    existing.packetVersion === incoming.packetVersion &&
    existing.paymentId === incoming.paymentId &&
    existing.senderDeviceIdentifier === incoming.senderDeviceIdentifier &&
    existing.authorizationId === incoming.authorizationId &&
    existing.receiverAccountNumber === incoming.receiverAccountNumber &&
    String(existing.amount) === String(incoming.amount) &&
    existing.currency === incoming.currency &&
    existing.createdAt === incoming.createdAt &&
    existing.expiresAt === incoming.expiresAt &&
    existing.signature === incoming.signature
  );
}

function arePublicKeysEqual(existingKey, incomingKey) {
  if (typeof existingKey === 'string' && typeof incomingKey === 'string') {
    if (existingKey.trim() === incomingKey.trim()) return true;
  }
  try {
    const a = typeof existingKey === 'string' ? JSON.parse(existingKey) : existingKey;
    const b = typeof incomingKey === 'string' ? JSON.parse(incomingKey) : incomingKey;
    return (
      a?.kty === b?.kty &&
      a?.crv === b?.crv &&
      a?.x === b?.x &&
      a?.y === b?.y
    );
  } catch {
    return false;
  }
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB is unavailable in this browser. Offline storage cannot be used.'));
      return;
    }

    let request;
    try {
      request = window.indexedDB.open(DB_NAME, DB_VERSION);
    } catch (error) {
      reject(getStorageError(error, 'Unable to open offline storage.'));
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(DEVICE_STORE)) {
        db.createObjectStore(DEVICE_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(PAYMENT_STORE)) {
        const paymentStore = db.createObjectStore(PAYMENT_STORE, { keyPath: 'paymentId' });
        paymentStore.createIndex('status', 'status', { unique: false });
        paymentStore.createIndex('receivedAt', 'receivedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(PUBLIC_KEY_STORE)) {
        db.createObjectStore(PUBLIC_KEY_STORE, { keyPath: 'deviceIdentifier' });
      }
      if (!db.objectStoreNames.contains(WALLET_STATE_STORE)) {
        db.createObjectStore(WALLET_STATE_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(WALLET_LEDGER_STORE)) {
        const ledger = db.createObjectStore(WALLET_LEDGER_STORE, { keyPath: 'id' });
        ledger.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(AUTH_STORE)) {
        const auths = db.createObjectStore(AUTH_STORE, { keyPath: 'authorizationId' });
        auths.createIndex('deviceIdentifier', 'deviceIdentifier', { unique: false });
      }
      if (!db.objectStoreNames.contains(REJECTED_STORE)) {
        db.createObjectStore(REJECTED_STORE, { keyPath: 'paymentId' });
      }
      if (!db.objectStoreNames.contains(DEMO_DEVICES_STORE)) {
        db.createObjectStore(DEMO_DEVICES_STORE, { keyPath: 'deviceIdentifier' });
      }
      if (!db.objectStoreNames.contains(SYNC_HISTORY_STORE)) {
        const syncs = db.createObjectStore(SYNC_HISTORY_STORE, { keyPath: 'syncEventId' });
        syncs.createIndex('syncedAt', 'syncedAt', { unique: false });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };

    request.onerror = () => {
      reject(getStorageError(request.error, 'Unable to open OfflinePay database.'));
    };

    request.onblocked = () => {
      reject(new Error('Database upgrade blocked. Close other OfflinePay tabs and retry.'));
    };
  });
}

async function runTx(storeName, mode, operation, fallbackMsg) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    let tx;
    let result;
    let requestError = null;
    try {
      tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const req = operation(store);
      if (req && typeof req === 'object' && 'onsuccess' in req) {
        req.onsuccess = () => {
          result = req.result;
        };
        req.onerror = (event) => {
          requestError = req.error;
          if (req.error?.name === 'ConstraintError') {
            event.preventDefault();
          }
        };
      }
    } catch (error) {
      db.close();
      reject(getStorageError(error, fallbackMsg));
      return;
    }

    tx.oncomplete = () => {
      db.close();
      if (requestError) {
        reject(requestError);
      } else {
        resolve(result);
      }
    };

    tx.onerror = () => {
      db.close();
      reject(getStorageError(tx.error || requestError, fallbackMsg));
    };

    tx.onabort = () => {
      db.close();
      reject(getStorageError(tx.error || requestError, fallbackMsg));
    };
  });
}

// ==========================================
// ACCOUNT-SCOPED DEVICE CRYPTO KEYS (non-extractable private CryptoKey)
// Legacy unscoped keys ("primary-device-key", "registered-device") are preserved
// untouched and are NEVER loaded or overwritten automatically.
// ==========================================
export function normalizeAccountNamespace(accountKey) {
  if (typeof accountKey !== 'string') return '';
  return accountKey.trim().toLowerCase();
}

export function getScopedDeviceKeyId(accountKey) {
  const ns = normalizeAccountNamespace(accountKey);
  if (!ns) {
    throw new Error('Authenticated account email is required to access device cryptographic keys.');
  }
  return `device-key:${ns}`;
}

export function getScopedDeviceInfoId(accountKey) {
  const ns = normalizeAccountNamespace(accountKey);
  if (!ns) {
    throw new Error('Authenticated account email is required to access registered device information.');
  }
  return `registered-device:${ns}`;
}

export async function saveDeviceKeyPair(accountKey, keyPair) {
  const ns = normalizeAccountNamespace(accountKey);
  const recordId = getScopedDeviceKeyId(ns);
  if (!keyPair?.privateKey || !keyPair?.publicKey) {
    throw new Error('Valid ECDSA key pair is required.');
  }
  await runTx(
    DEVICE_STORE,
    'readwrite',
    (store) =>
      store.put({
        id: recordId,
        accountKey: ns,
        privateKey: keyPair.privateKey,
        publicKey: keyPair.publicKey,
        createdAt: Date.now(),
      }),
    'Unable to save device cryptographic keys.'
  );
  return true;
}

export async function getDeviceKeyPair(accountKey) {
  const ns = normalizeAccountNamespace(accountKey);
  if (!ns) return null;
  const recordId = getScopedDeviceKeyId(ns);
  const record = await runTx(
    DEVICE_STORE,
    'readonly',
    (store) => store.get(recordId),
    'Unable to read device cryptographic keys.'
  );
  if (!record?.privateKey || !record?.publicKey) return null;
  if (record.accountKey && record.accountKey !== ns) return null;
  return {
    privateKey: record.privateKey,
    publicKey: record.publicKey,
    createdAt: record.createdAt || null,
    accountKey: ns,
  };
}

export async function saveDeviceInfo(accountKey, deviceInfo) {
  const ns = normalizeAccountNamespace(accountKey);
  const recordId = getScopedDeviceInfoId(ns);
  if (!deviceInfo?.deviceIdentifier) {
    throw new Error('Valid device identifier is required.');
  }
  await runTx(
    DEVICE_STORE,
    'readwrite',
    (store) =>
      store.put({
        id: recordId,
        accountKey: ns,
        deviceIdentifier: deviceInfo.deviceIdentifier,
        deviceName: deviceInfo.deviceName || 'Browser Device',
        status: deviceInfo.status || 'ACTIVE',
        publicKeyRegistered: deviceInfo.publicKeyRegistered !== false,
        registeredAt: deviceInfo.registeredAt || Date.now(),
      }),
    'Unable to save registered device information.'
  );
  return true;
}

export async function getDeviceInfo(accountKey) {
  const ns = normalizeAccountNamespace(accountKey);
  if (!ns) return null;
  const recordId = getScopedDeviceInfoId(ns);
  const record = await runTx(
    DEVICE_STORE,
    'readonly',
    (store) => store.get(recordId),
    'Unable to read registered device information.'
  );
  if (!record) return null;
  if (record.accountKey && record.accountKey !== ns) return null;
  return record;
}

// ==========================================
// PENDING & RECEIVED PAYMENTS
// ==========================================
export async function savePendingPayment(packet, meta = {}) {
  if (!packet?.paymentId || typeof packet.paymentId !== 'string') {
    throw new Error('Valid payment ID is required.');
  }

  // Strip any accidental credential fields before persisting
  const { password, accessToken, token, privateKey, ...safePacket } = packet;

  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    let tx;
    let rejection = null;

    try {
      tx = db.transaction(PAYMENT_STORE, 'readwrite');
      const store = tx.objectStore(PAYMENT_STORE);
      const getReq = store.get(safePacket.paymentId);

      getReq.onsuccess = () => {
        const existing = getReq.result;
        if (existing) {
          if (!arePacketsIdentical(existing, safePacket)) {
            rejection = createTypedError(
              'PAYMENT_CONFLICT',
              'Security conflict: this payment ID already exists locally with different packet contents.'
            );
            return;
          }

          if (existing.direction === 'SENT' && meta.direction === 'RECEIVED') {
            rejection = createTypedError(
              'DUPLICATE_PAYMENT',
              'This payment ID is already stored in this browser as an outgoing SENT payment. Test receiver acceptance in a separate browser or profile.'
            );
            return;
          }

          rejection = createTypedError(
            'DUPLICATE_PAYMENT',
            'This payment has already been received and saved locally.'
          );
          return;
        }

        const addReq = store.add({
          ...safePacket,
          status: 'PENDING',
          verificationStatus: meta.verificationStatus || 'LOCALLY_VERIFIED',
          syncStatus: 'PENDING_SYNC',
          direction: meta.direction || 'RECEIVED',
          keySource: meta.keySource || 'UNKNOWN',
          receivedAt: Date.now(),
          isDemo: Boolean(meta.isDemo),
        });

        addReq.onerror = (event) => {
          if (addReq.error?.name === 'ConstraintError') {
            event.preventDefault();
            rejection = createTypedError(
              'DUPLICATE_PAYMENT',
              'This payment ID has already been recorded locally.'
            );
          } else {
            rejection = getStorageError(addReq.error, 'Unable to save pending payment.');
          }
        };
      };

      getReq.onerror = () => {
        rejection = getStorageError(getReq.error, 'Unable to check existing payment records.');
      };
    } catch (error) {
      db.close();
      reject(getStorageError(error, 'Unable to save pending payment.'));
      return;
    }

    tx.oncomplete = () => {
      db.close();
      if (rejection) {
        reject(rejection);
      } else {
        resolve({ saved: true, duplicate: false });
      }
    };

    tx.onerror = () => {
      db.close();
      if (rejection) {
        reject(rejection);
      } else if (tx.error?.name === 'ConstraintError') {
        reject(
          createTypedError(
            'DUPLICATE_PAYMENT',
            'This payment ID has already been recorded locally.'
          )
        );
      } else {
        reject(getStorageError(tx.error, 'Unable to save pending payment.'));
      }
    };

    tx.onabort = () => {
      db.close();
      if (rejection) {
        reject(rejection);
      } else {
        reject(getStorageError(tx.error, 'Saving pending payment was interrupted.'));
      }
    };
  });
}

export async function updatePendingPayment(paymentId, updates) {
  const existing = await getPendingPayment(paymentId);
  if (!existing) {
    throw new Error(`Payment ${paymentId} not found in local store.`);
  }
  const updated = { ...existing, ...updates };
  await runTx(
    PAYMENT_STORE,
    'readwrite',
    (store) => store.put(updated),
    'Unable to update local payment record.'
  );
  return updated;
}

export async function getPendingPayments() {
  const items = await runTx(
    PAYMENT_STORE,
    'readonly',
    (store) => store.getAll(),
    'Unable to load pending payments.'
  );
  return (items || []).sort((a, b) => (b.receivedAt || b.createdAt || 0) - (a.receivedAt || a.createdAt || 0));
}

export async function getPendingPayment(paymentId) {
  const item = await runTx(
    PAYMENT_STORE,
    'readonly',
    (store) => store.get(paymentId),
    'Unable to load payment record.'
  );
  return item || null;
}

export async function saveRejectedPayment(packet, reason = 'Rejected by receiver') {
  const id = packet?.paymentId || `REJ-${Date.now()}`;
  const { password, accessToken, token, privateKey, ...safePacket } = packet || {};
  await runTx(
    REJECTED_STORE,
    'readwrite',
    (store) =>
      store.put({
        ...safePacket,
        paymentId: id,
        status: 'REJECTED',
        verificationStatus: safePacket.verificationStatus || 'REJECTED',
        syncStatus: 'NOT_SYNCED',
        rejectionReason: reason,
        direction: safePacket.direction || 'RECEIVED',
        receivedAt: Date.now(),
      }),
    'Unable to record rejected payment.'
  );
  return true;
}

export async function getRejectedPayments() {
  const items = await runTx(
    REJECTED_STORE,
    'readonly',
    (store) => store.getAll(),
    'Unable to load rejected payments.'
  );
  return (items || []).sort((a, b) => (b.receivedAt || 0) - (a.receivedAt || 0));
}

// ==========================================
// SENDER PUBLIC KEY CACHE (idempotent, never blindly overwrites)
// ==========================================
export async function saveSenderPublicKey(deviceInfo) {
  if (!deviceInfo?.deviceIdentifier || !deviceInfo?.publicKey) {
    throw new Error('Valid device identifier and public key are required.');
  }
  if (deviceInfo.status !== 'ACTIVE') {
    throw new Error('Cannot cache a public key for an inactive or revoked device.');
  }

  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    let tx;
    let rejection = null;
    let outcome = { status: 'CACHED', reused: false };

    try {
      tx = db.transaction(PUBLIC_KEY_STORE, 'readwrite');
      const store = tx.objectStore(PUBLIC_KEY_STORE);
      const getReq = store.get(deviceInfo.deviceIdentifier);

      getReq.onsuccess = () => {
        const existing = getReq.result;
        if (existing) {
          if (arePublicKeysEqual(existing.publicKey, deviceInfo.publicKey)) {
            outcome = { status: 'REUSED', reused: true };
            return;
          }
          rejection = createTypedError(
            'PUBLIC_KEY_CONFLICT',
            'Security conflict: this device identifier is already cached with a different public key.'
          );
          return;
        }

        const addReq = store.add({
          deviceIdentifier: deviceInfo.deviceIdentifier,
          publicKey: deviceInfo.publicKey,
          status: deviceInfo.status,
          cachedAt: Date.now(),
        });

        addReq.onerror = (event) => {
          if (addReq.error?.name === 'ConstraintError') {
            event.preventDefault();
            rejection = createTypedError(
              'PUBLIC_KEY_CONFLICT',
              'Security conflict: sender device key changed during caching.'
            );
          } else {
            rejection = getStorageError(addReq.error, 'Unable to cache sender public key.');
          }
        };
      };

      getReq.onerror = () => {
        rejection = getStorageError(getReq.error, 'Unable to read cached sender public key.');
      };
    } catch (error) {
      db.close();
      reject(getStorageError(error, 'Unable to cache sender public key.'));
      return;
    }

    tx.oncomplete = () => {
      db.close();
      if (rejection) {
        reject(rejection);
      } else {
        resolve(outcome);
      }
    };

    tx.onerror = () => {
      db.close();
      reject(rejection || getStorageError(tx.error, 'Unable to cache sender public key.'));
    };

    tx.onabort = () => {
      db.close();
      reject(rejection || getStorageError(tx.error, 'Caching sender public key was interrupted.'));
    };
  });
}

export async function getCachedSenderPublicKey(deviceIdentifier) {
  if (!deviceIdentifier) return null;
  const record = await runTx(
    PUBLIC_KEY_STORE,
    'readonly',
    (store) => store.get(deviceIdentifier),
    'Unable to read cached sender public key.'
  );
  return record || null;
}

export async function getAllCachedSenderPublicKeys() {
  const items = await runTx(
    PUBLIC_KEY_STORE,
    'readonly',
    (store) => store.getAll(),
    'Unable to read cached public keys.'
  );
  return items || [];
}

// ==========================================
// OFFLINE-FIRST WALLET, AUTHORIZATIONS & DEMO DEVICES
// ==========================================
export async function saveWalletState(state) {
  await runTx(
    WALLET_STATE_STORE,
    'readwrite',
    (store) => store.put({ ...state, id: 'primary-wallet', updatedAt: Date.now() }),
    'Unable to save wallet state.'
  );
  return state;
}

export async function getWalletState() {
  return (
    (await runTx(
      WALLET_STATE_STORE,
      'readonly',
      (store) => store.get('primary-wallet'),
      'Unable to read wallet state.'
    )) || null
  );
}

export async function addWalletLedgerEntry(entry) {
  await runTx(
    WALLET_LEDGER_STORE,
    'readwrite',
    (store) => store.put(entry),
    'Unable to record wallet ledger entry.'
  );
  return entry;
}

export async function getWalletLedgerEntries() {
  const items = await runTx(
    WALLET_LEDGER_STORE,
    'readonly',
    (store) => store.getAll(),
    'Unable to load wallet ledger entries.'
  );
  return (items || []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function saveAuthorization(auth) {
  await runTx(
    AUTH_STORE,
    'readwrite',
    (store) => store.put(auth),
    'Unable to save offline authorization.'
  );
  return auth;
}

export async function getAuthorizations() {
  const items = await runTx(
    AUTH_STORE,
    'readonly',
    (store) => store.getAll(),
    'Unable to load offline authorizations.'
  );
  return (items || []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function saveDemoDevice(device) {
  await runTx(
    DEMO_DEVICES_STORE,
    'readwrite',
    (store) => store.put(device),
    'Unable to save device record.'
  );
  return device;
}

export async function getDemoDevices() {
  const items = await runTx(
    DEMO_DEVICES_STORE,
    'readonly',
    (store) => store.getAll(),
    'Unable to load device records.'
  );
  return (items || []).sort((a, b) => (b.registeredAt || 0) - (a.registeredAt || 0));
}

export async function addSyncHistoryEntry(entry) {
  await runTx(
    SYNC_HISTORY_STORE,
    'readwrite',
    (store) => store.put(entry),
    'Unable to record sync history entry.'
  );
  return entry;
}

export async function getSyncHistoryEntries() {
  const items = await runTx(
    SYNC_HISTORY_STORE,
    'readonly',
    (store) => store.getAll(),
    'Unable to load sync history.'
  );
  return (items || []).sort((a, b) => (b.syncedAt || 0) - (a.syncedAt || 0));
}
