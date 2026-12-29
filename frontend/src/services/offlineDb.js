const DB_NAME = 'offlinepay_db';
const DB_VERSION = 1;
const QUEUE_STORE = 'offline_queue';
const SYNC_HISTORY_STORE = 'sync_history';

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        const queueStore = db.createObjectStore(QUEUE_STORE, { keyPath: 'clientTxnId' });
        queueStore.createIndex('syncState', 'syncState', { unique: false });
        queueStore.createIndex('idempotencyKey', 'idempotencyKey', { unique: true });
        queueStore.createIndex('createdAt', 'createdAt', { unique: false });
        queueStore.createIndex('userId', 'userId', { unique: false });
      }
      if (!db.objectStoreNames.contains(SYNC_HISTORY_STORE)) {
        const historyStore = db.createObjectStore(SYNC_HISTORY_STORE, { keyPath: 'syncEventId' });
        historyStore.createIndex('syncedAt', 'syncedAt', { unique: false });
        historyStore.createIndex('clientTxnId', 'clientTxnId', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB.'));
  });
}

/**
 * Strips any sensitive fields so raw passwords, tokens, or credentials
 * are NEVER persisted inside IndexedDB.
 */
function sanitizeOfflineRecord(record) {
  const {
    password,
    passwordHash,
    token,
    accessToken,
    refreshToken,
    pin,
    ...safeFields
  } = record;
  return safeFields;
}

export async function enqueueOfflinePayment(record) {
  const db = await openDatabase();
  const safeRecord = sanitizeOfflineRecord({
    ...record,
    status: 'PENDING', // Always PENDING until backend verifies
    syncState: 'LOCAL_QUEUED',
    syncAttempts: 0,
    lastSyncError: null,
  });

  return new Promise((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, 'readwrite');
    const store = tx.objectStore(QUEUE_STORE);
    const idempIndex = store.index('idempotencyKey');
    const lookup = idempIndex.get(safeRecord.idempotencyKey);

    lookup.onsuccess = () => {
      if (lookup.result) {
        resolve({ duplicate: true, record: lookup.result });
        return;
      }
      const addReq = store.add(safeRecord);
      addReq.onsuccess = () => resolve({ duplicate: false, record: safeRecord });
      addReq.onerror = () => reject(addReq.error);
    };
    lookup.onerror = () => reject(lookup.error);
  });
}

export async function getAllOfflineQueueItems(userId = null) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, 'readonly');
    const store = tx.objectStore(QUEUE_STORE);
    const req = store.getAll();
    req.onsuccess = () => {
      const items = req.result || [];
      const filtered = userId ? items.filter((item) => String(item.userId) === String(userId)) : items;
      filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      resolve(filtered);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getOfflineQueueItem(clientTxnId) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, 'readonly');
    const req = tx.objectStore(QUEUE_STORE).get(clientTxnId);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function updateOfflineQueueItem(clientTxnId, updates) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, 'readwrite');
    const store = tx.objectStore(QUEUE_STORE);
    const getReq = store.get(clientTxnId);

    getReq.onsuccess = () => {
      const existing = getReq.result;
      if (!existing) {
        reject(new Error(`Offline transaction ${clientTxnId} not found.`));
        return;
      }
      const next = sanitizeOfflineRecord({ ...existing, ...updates });
      const putReq = store.put(next);
      putReq.onsuccess = () => resolve(next);
      putReq.onerror = () => reject(putReq.error);
    };
    getReq.onerror = () => reject(getReq.error);
  });
}

export async function recordSyncHistory(entry) {
  const db = await openDatabase();
  const safeEntry = sanitizeOfflineRecord(entry);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SYNC_HISTORY_STORE, 'readwrite');
    const req = tx.objectStore(SYNC_HISTORY_STORE).put(safeEntry);
    req.onsuccess = () => resolve(safeEntry);
    req.onerror = () => reject(req.error);
  });
}

export async function getSyncHistory(limit = 50) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SYNC_HISTORY_STORE, 'readonly');
    const req = tx.objectStore(SYNC_HISTORY_STORE).getAll();
    req.onsuccess = () => {
      const items = (req.result || []).sort(
        (a, b) => new Date(b.syncedAt) - new Date(a.syncedAt)
      );
      resolve(items.slice(0, limit));
    };
    req.onerror = () => reject(req.error);
  });
}

export async function clearSyncedQueueItems() {
  const db = await openDatabase();
  const items = await getAllOfflineQueueItems();
  const toDelete = items.filter((item) => item.syncState === 'SYNCED');
  if (toDelete.length === 0) return 0;

  return new Promise((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, 'readwrite');
    const store = tx.objectStore(QUEUE_STORE);
    toDelete.forEach((item) => store.delete(item.clientTxnId));
    tx.oncomplete = () => resolve(toDelete.length);
    tx.onerror = () => reject(tx.error);
  });
}
