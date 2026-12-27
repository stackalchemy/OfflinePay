

const DB_NAME = "OfflinePayDB";
const DB_VERSION = 1;
const STORE_NAME = "deviceKeys";

function openDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = () => {
            const db = request.result;

            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, {
                    keyPath: "id",
                });
            }
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

export async function saveDeviceKeyPair(keyPair) {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, "readwrite");
        const store = transaction.objectStore(STORE_NAME);

        store.put({
            id: "primary-device-key",
            privateKey: keyPair.privateKey,
            publicKey: keyPair.publicKey,
        });

        transaction.oncomplete = () => {
            db.close();
            resolve(true);
        };

        transaction.onerror = () => {
            db.close();
            reject(transaction.error);
        };

        transaction.onabort = () => {
            db.close();
            reject(transaction.error);
        };
    });
}

export async function getDeviceKeyPair() {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, "readonly");
        const store = transaction.objectStore(STORE_NAME);

        const request = store.get("primary-device-key");

        request.onsuccess = () => {
            const result = request.result;

            resolve(
                result
                    ? {
                        privateKey: result.privateKey,
                        publicKey: result.publicKey,
                    }
                    : null
            );
        };

        request.onerror = () => reject(request.error);

        transaction.oncomplete = () => db.close();

        transaction.onabort = () => {
            db.close();
            reject(transaction.error);
        };
    });
}


export async function saveDeviceInfo(deviceInfo) {
    if (!deviceInfo?.deviceIdentifier) {
        throw new Error("Valid device identifier is required.");
    }

    const db = await openDatabase();

    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, "readwrite");
        const store = transaction.objectStore(STORE_NAME);

        store.put({
            id: "registered-device",
            deviceIdentifier: deviceInfo.deviceIdentifier,
            deviceName: deviceInfo.deviceName,
            status: deviceInfo.status,
        });

        transaction.oncomplete = () => {
            db.close();
            resolve(true);
        };

        transaction.onerror = () => {
            db.close();
            reject(transaction.error);
        };

        transaction.onabort = () => {
            db.close();
            reject(transaction.error);
        };
    });
}

export async function getDeviceInfo() {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, "readonly");
        const store = transaction.objectStore(STORE_NAME);

        const request = store.get("registered-device");

        request.onsuccess = () => {
            resolve(request.result || null);
        };

        request.onerror = () => reject(request.error);

        transaction.oncomplete = () => db.close();

        transaction.onabort = () => {
            db.close();
            reject(transaction.error);
        };
    });
}

