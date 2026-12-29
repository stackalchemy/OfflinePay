import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import { useNetwork } from './NetworkContext';
import { accountApi } from '../api/accountApi';
import { walletApi } from '../api/walletApi';
import { authorizationApi, toLocalDateTimeString } from '../api/authorizationApi';
import { deviceApi } from '../api/deviceApi';
import { paymentApi } from '../api/paymentApi';
import {
  exportDevicePublicKey,
  generateDeviceKeyPair,
  generateIdempotencyKey,
} from '../services/crypto/deviceCrypto';
import {
  addWalletLedgerEntry,
  getAllCachedSenderPublicKeys,
  getAuthorizations,
  getDemoDevices,
  getDeviceInfo,
  getDeviceKeyPair,
  getPendingPayments,
  getRejectedPayments,
  getSyncHistoryEntries,
  getWalletLedgerEntries,
  getWalletState,
  normalizeAccountNamespace,
  saveAuthorization,
  saveDemoDevice,
  saveDeviceInfo,
  saveDeviceKeyPair,
  savePendingPayment,
  saveRejectedPayment,
  saveSenderPublicKey,
  saveWalletState,
} from '../services/indexeddb/offlineDb';
import {
  createSeedAuthorizations,
  createSeedDemoDevices,
  createSeedHistoricalTransactions,
  createSeedLedger,
  DEMO_WALLET_DEFAULTS,
} from '../services/offline/demoStore';
import { syncService } from '../services/sync/syncService';

const WalletContext = createContext(null);

function computeAuthStatus(auth) {
  if (auth.status === 'REVOKED') return 'REVOKED';
  if (Number(auth.remainingAmount) <= 0) return 'EXHAUSTED';
  if (Number(auth.expiresAt) <= Date.now()) return 'EXPIRED';
  return 'ACTIVE';
}

function mapBackendWalletTransaction(tx) {
  const type = String(tx.transactionType || 'UNKNOWN').toUpperCase();
  const direction = type === 'LOAD' ? 'CREDIT' : 'DEBIT';
  const descriptionMap = {
    LOAD: 'Loaded from Main Account',
    WITHDRAW: 'Withdrawn to Main Account',
    PAYMENT: 'Offline Wallet Payment',
  };
  return {
    id: tx.reference || String(tx.transactionId ?? '—'),
    transactionId: tx.transactionId ?? null,
    reference: tx.reference ?? null,
    type,
    direction,
    description: descriptionMap[type] || `Wallet ${type}`,
    status: tx.status || 'UNKNOWN',
    amount: tx.amount,
    balanceAfter: null, // Backend OfflineWalletTransactionResponseDTO does not include balanceAfter
    createdAt: tx.createdAt,
    isDemo: false,
  };
}

export function WalletProvider({ children }) {
  const { user, isAuthenticated, isDemoMode } = useAuth();
  const { isOnline } = useNetwork();
  const accountKey = useMemo(
    () => (user?.email ? normalizeAccountNamespace(user.email) : ''),
    [user?.email]
  );

  const [hydrating, setHydrating] = useState(true);
  const [storageError, setStorageError] = useState('');

  const [wallet, setWallet] = useState(null);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState('');
  const [walletNotFound, setWalletNotFound] = useState(false);
  const [walletLimits, setWalletLimits] = useState(null);
  const [walletActionLoading, setWalletActionLoading] = useState(false);
  const [account, setAccount] = useState(null);
  const [accountLoading, setAccountLoading] = useState(false);
  const [accountError, setAccountError] = useState('');
  const [ledger, setLedger] = useState([]);
  const [authorizations, setAuthorizations] = useState([]);
  const [authorizationsLoading, setAuthorizationsLoading] = useState(false);
  const [authorizationsError, setAuthorizationsError] = useState('');
  const [authActionLoading, setAuthActionLoading] = useState(false);
  const [pendingPayments, setPendingPayments] = useState([]);
  const [rejectedPayments, setRejectedPayments] = useState([]);
  const [historicalDemoTxns, setHistoricalDemoTxns] = useState([]);
  const [backendPaymentHistory, setBackendPaymentHistory] = useState([]);
  const [paymentHistoryLoading, setPaymentHistoryLoading] = useState(false);
  const [paymentHistoryError, setPaymentHistoryError] = useState('');
  const [syncHistory, setSyncHistory] = useState([]);

  const [currentDevice, setCurrentDevice] = useState(null);
  const [hasLocalKeyPair, setHasLocalKeyPair] = useState(false);
  const [devices, setDevices] = useState([]);
  const [cachedPublicKeys, setCachedPublicKeys] = useState([]);
  const [devicesError, setDevicesError] = useState('');
  const [devicesLoading, setDevicesLoading] = useState(false);

  const hydrateFromIndexedDb = useCallback(async () => {
    setHydrating(true);
    setStorageError('');
    try {
      const [localDevice, localKeyPair, pending, rejected, cachedKeys, syncEntries] =
        await Promise.all([
          accountKey ? getDeviceInfo(accountKey) : Promise.resolve(null),
          accountKey ? getDeviceKeyPair(accountKey) : Promise.resolve(null),
          getPendingPayments(),
          getRejectedPayments(),
          getAllCachedSenderPublicKeys(),
          getSyncHistoryEntries(),
        ]);

      setHasLocalKeyPair(Boolean(localKeyPair));
      setPendingPayments(pending);
      setRejectedPayments(rejected);
      setCachedPublicKeys(cachedKeys);
      setSyncHistory(syncEntries);

      if (isDemoMode) {
        setCurrentDevice(localDevice);
        let walletState = await getWalletState();
        if (!walletState) {
          walletState = await saveWalletState(DEMO_WALLET_DEFAULTS);
        }
        setWallet(walletState);

        let ledgerEntries = await getWalletLedgerEntries();
        if (ledgerEntries.length === 0) {
          const seed = createSeedLedger();
          for (const entry of seed) {
            await addWalletLedgerEntry(entry);
          }
          ledgerEntries = seed.sort((a, b) => b.createdAt - a.createdAt);
        }
        setLedger(ledgerEntries);

        let demoDevices = await getDemoDevices();
        if (demoDevices.length === 0) {
          const seedDevs = createSeedDemoDevices();
          for (const d of seedDevs) {
            await saveDemoDevice(d);
          }
          demoDevices = seedDevs;
        }
        const mergedDevices = localDevice
          ? [
              { ...localDevice, isCurrentDevice: true, keyAlgorithm: 'ECDSA P-256' },
              ...demoDevices.filter((d) => d.deviceIdentifier !== localDevice.deviceIdentifier),
            ]
          : demoDevices;
        setDevices(mergedDevices);

        let authList = await getAuthorizations();
        if (authList.length === 0) {
          const seedAuths = createSeedAuthorizations(localDevice?.deviceIdentifier || null);
          for (const a of seedAuths) {
            await saveAuthorization(a);
          }
          authList = seedAuths;
        }
        setAuthorizations(authList.map((a) => ({ ...a, status: computeAuthStatus(a) })));
        setHistoricalDemoTxns(createSeedHistoricalTransactions());
      } else {
        // Real backend mode: never fabricate balances/transactions and never mark a local
        // device as current until confirmed against the authenticated user's backend device list.
        setHistoricalDemoTxns([]);
        if (!isOnline && localDevice) {
          setCurrentDevice(localDevice);
          setDevices([{ ...localDevice, isCurrentDevice: true, keyAlgorithm: 'ECDSA P-256' }]);
        } else {
          setCurrentDevice(null);
          setDevices([]);
        }
      }
    } catch (err) {
      setStorageError(err?.message || 'Unable to access IndexedDB offline storage.');
    } finally {
      setHydrating(false);
    }
  }, [isDemoMode, isOnline, accountKey]);

  const fetchMyAccount = useCallback(async () => {
    if (!isAuthenticated || isDemoMode) {
      setAccount(null);
      setAccountError('');
      setAccountLoading(false);
      return null;
    }

    if (!isOnline) {
      setAccountError('You are offline. Unable to refresh main account details from the backend.');
      setAccountLoading(false);
      return null;
    }

    setAccountLoading(true);
    setAccountError('');
    try {
      const data = await accountApi.getMyAccount();
      setAccount(data);
      return data;
    } catch (err) {
      setAccount(null);
      setAccountError(err?.message || 'Unable to load account details from the backend.');
      return null;
    } finally {
      setAccountLoading(false);
    }
  }, [isAuthenticated, isDemoMode, isOnline]);

  const fetchMyWallet = useCallback(async () => {
    if (!isAuthenticated || isDemoMode) {
      setWalletLoading(false);
      setWalletError('');
      setWalletNotFound(false);
      setWalletLimits(null);
      return null;
    }

    if (!isOnline) {
      setWalletError('You are offline. Unable to refresh offline wallet from the backend.');
      setWalletLoading(false);
      return null;
    }

    setWalletLoading(true);
    setWalletError('');
    setWalletNotFound(false);

    try {
      const walletDto = await walletApi.getWalletSummary();

      const [limitsResult, txResult] = await Promise.allSettled([
        walletApi.getWalletLimits(),
        walletApi.getWalletTransactions(),
      ]);

      const limits = limitsResult.status === 'fulfilled' ? limitsResult.value : null;
      const transactions = txResult.status === 'fulfilled' ? txResult.value : [];

      setWalletLimits(limits);
      setWallet({
        walletId: walletDto.walletId,
        walletBalance: walletDto.balance,
        reservedBalance: walletDto.reservedBalance,
        availableBalance: walletDto.availableBalance,
        walletStatus: walletDto.status,
        createdAt: walletDto.createdAt,
        maxWalletBalance: limits?.maxBalance ?? null,
        maxTransactionLimit: limits?.maxTransactionAmount ?? null,
        currency: 'INR',
        isDemo: false,
      });

      const mappedLedger = transactions
        .map(mapBackendWalletTransaction)
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      setLedger(mappedLedger);

      const partialErrors = [];
      if (limitsResult.status === 'rejected') {
        partialErrors.push(limitsResult.reason?.message || 'Unable to load wallet limits.');
      }
      if (txResult.status === 'rejected') {
        partialErrors.push(txResult.reason?.message || 'Unable to load wallet transactions.');
      }
      if (partialErrors.length > 0) {
        setWalletError(partialErrors.join(' '));
      }

      return walletDto;
    } catch (err) {
      setWallet(null);
      setWalletLimits(null);
      setLedger([]);
      if (err?.status === 404) {
        // First-time user: confirmed 404 — do NOT auto-create on GET
        setWalletNotFound(true);
        setWalletError('');
      } else {
        setWalletNotFound(false);
        setWalletError(err?.message || 'Unable to load offline wallet from the backend.');
      }
      return null;
    } finally {
      setWalletLoading(false);
    }
  }, [isAuthenticated, isDemoMode, isOnline]);

  const fetchMyAuthorizations = useCallback(async () => {
    if (!isAuthenticated || isDemoMode) {
      setAuthorizationsLoading(false);
      setAuthorizationsError('');
      return null;
    }

    if (!isOnline) {
      setAuthorizationsError('You are offline. Unable to refresh offline authorizations from the backend.');
      setAuthorizationsLoading(false);
      return null;
    }

    setAuthorizationsLoading(true);
    setAuthorizationsError('');
    try {
      const list = await authorizationApi.listAuthorizations();
      const sorted = [...list].sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
      setAuthorizations(sorted);
      return sorted;
    } catch (err) {
      if (err?.status === 404) {
        // No wallet yet or empty state — don't show alarming error when walletNotFound
        setAuthorizations([]);
        setAuthorizationsError('');
      } else {
        setAuthorizations([]);
        setAuthorizationsError(err?.message || 'Unable to load offline authorizations from the backend.');
      }
      return null;
    } finally {
      setAuthorizationsLoading(false);
    }
  }, [isAuthenticated, isDemoMode, isOnline]);

  const fetchAndReconcilePaymentHistory = useCallback(async () => {
    if (!isAuthenticated || isDemoMode) {
      setBackendPaymentHistory([]);
      setPaymentHistoryError('');
      setPaymentHistoryLoading(false);
      return null;
    }

    if (!isOnline) {
      setPaymentHistoryError('You are offline. Showing locally saved transactions only.');
      setPaymentHistoryLoading(false);
      return null;
    }

    setPaymentHistoryLoading(true);
    setPaymentHistoryError('');
    try {
      const page = await paymentApi.getMyPaymentHistory({ page: 0, size: 50 });
      const items = page.content || [];
      setBackendPaymentHistory(items);

      // Reconcile local outgoing SENT packets matching confirmed backend SUCCESS payments
      const currentLocal = await getPendingPayments();
      const reconciliation = await syncService.reconcileOutgoingPayments({
        localPayments: currentLocal,
        backendTransactions: items,
      });

      if (reconciliation.reconciled > 0) {
        const [updatedPending, updatedSyncs] = await Promise.all([
          getPendingPayments(),
          getSyncHistoryEntries(),
        ]);
        setPendingPayments(updatedPending);
        setSyncHistory(updatedSyncs);
      }

      return { page, reconciliation };
    } catch (err) {
      setPaymentHistoryError(err?.message || 'Unable to load payment history from the backend.');
      return null;
    } finally {
      setPaymentHistoryLoading(false);
    }
  }, [isAuthenticated, isDemoMode, isOnline]);

  useEffect(() => {
    if (isAuthenticated) {
      hydrateFromIndexedDb();
    } else {
      setHydrating(false);
      setAccount(null);
      setAccountError('');
      setAccountLoading(false);
      setWallet(null);
      setWalletLimits(null);
      setWalletError('');
      setWalletNotFound(false);
      setWalletLoading(false);
      setAuthorizations([]);
      setAuthorizationsError('');
      setAuthorizationsLoading(false);
      setBackendPaymentHistory([]);
      setPaymentHistoryError('');
      setPaymentHistoryLoading(false);
      setCurrentDevice(null);
      setHasLocalKeyPair(false);
      setDevices([]);
      setDevicesError('');
      setLedger([]);
    }
  }, [isAuthenticated, hydrateFromIndexedDb]);

  useEffect(() => {
    if (isAuthenticated && !isDemoMode) {
      fetchMyAccount();
      fetchMyWallet();
      fetchMyAuthorizations();
      fetchAndReconcilePaymentHistory();
    } else {
      setAccount(null);
      setAccountError('');
      setAccountLoading(false);
      setWalletError('');
      setWalletNotFound(false);
      setWalletLoading(false);
      setWalletLimits(null);
      setAuthorizationsError('');
      setAuthorizationsLoading(false);
      setBackendPaymentHistory([]);
      setPaymentHistoryError('');
      setPaymentHistoryLoading(false);
    }
  }, [
    isAuthenticated,
    isDemoMode,
    isOnline,
    fetchMyAccount,
    fetchMyWallet,
    fetchMyAuthorizations,
    fetchAndReconcilePaymentHistory,
  ]);

  // Derived wallet balances: Available Balance = Wallet Balance - Reserved Balance
  // In real backend mode, trust the authoritative server status verbatim.
  const normalizedAuthorizations = useMemo(
    () =>
      isDemoMode
        ? authorizations.map((a) => ({ ...a, status: computeAuthStatus(a) }))
        : authorizations,
    [authorizations, isDemoMode]
  );

  const reservedBalance = useMemo(() => {
    return normalizedAuthorizations
      .filter((a) => a.status === 'ACTIVE')
      .reduce((sum, a) => sum + Number(a.remainingAmount || 0), 0);
  }, [normalizedAuthorizations]);

  const walletSummary = useMemo(() => {
    if (!wallet) return null;
    if (isDemoMode) {
      const total = Number(wallet.walletBalance || 0);
      const reserved = Number(reservedBalance.toFixed(2));
      const available = Number(Math.max(0, total - reserved).toFixed(2));
      return {
        ...wallet,
        walletBalance: total,
        reservedBalance: reserved,
        availableBalance: available,
      };
    }

    // Real backend mode: use server-authoritative values directly; never fabricate if absent
    return {
      ...wallet,
      mainAccountBalance: account?.balance ?? null,
      reservedBalance:
        wallet.reservedBalance !== undefined ? wallet.reservedBalance : null,
      availableBalance:
        wallet.availableBalance !== undefined ? wallet.availableBalance : null,
    };
  }, [wallet, isDemoMode, reservedBalance, account]);

  const createMyWallet = useCallback(async () => {
    if (isDemoMode) return null;
    if (!isOnline) {
      throw new Error('Internet connectivity is required to create an offline wallet.');
    }
    if (walletActionLoading) {
      throw new Error('A wallet operation is already in progress.');
    }

    setWalletActionLoading(true);
    setWalletError('');
    try {
      const created = await walletApi.createWallet();
      setWalletNotFound(false);
      await Promise.all([fetchMyWallet(), fetchMyAccount()]);
      return created;
    } finally {
      setWalletActionLoading(false);
    }
  }, [isDemoMode, isOnline, walletActionLoading, fetchMyWallet, fetchMyAccount]);

  // Wallet operations (Demo Mode local simulation vs Real Backend API with Idempotency-Key)
  const loadWallet = useCallback(
    async (amount, { idempotencyKey } = {}) => {
      if (!isDemoMode) {
        if (!isOnline) {
          throw new Error('Internet connectivity is required to load the offline wallet.');
        }
        if (walletActionLoading) {
          throw new Error('A wallet operation is already in progress.');
        }
        setWalletActionLoading(true);
        try {
          const tx = await walletApi.loadWallet({
            amount,
            idempotencyKey: idempotencyKey || generateIdempotencyKey(),
          });
          await Promise.all([fetchMyAccount(), fetchMyWallet()]);
          return mapBackendWalletTransaction(tx);
        } finally {
          setWalletActionLoading(false);
        }
      }
      const num = Number(amount);
      if (!walletSummary) throw new Error('Wallet state is unavailable.');
      if (num > walletSummary.mainAccountBalance) {
        throw new Error('Insufficient main account balance.');
      }
      if (walletSummary.walletBalance + num > walletSummary.maxWalletBalance) {
        throw new Error(
          `Exceeds maximum wallet balance of ₹${walletSummary.maxWalletBalance.toLocaleString('en-IN')}.`
        );
      }

      const nextState = {
        ...wallet,
        mainAccountBalance: Number((wallet.mainAccountBalance - num).toFixed(2)),
        walletBalance: Number((wallet.walletBalance + num).toFixed(2)),
      };
      await saveWalletState(nextState);
      setWallet(nextState);

      const entry = {
        id: `LED-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        type: 'LOAD',
        amount: num,
        direction: 'CREDIT',
        description: 'Loaded from Main Account (Demo)',
        status: 'SETTLED',
        balanceAfter: nextState.walletBalance,
        createdAt: Date.now(),
        isDemo: true,
      };
      await addWalletLedgerEntry(entry);
      setLedger((prev) => [entry, ...prev]);
      return entry;
    },
    [isDemoMode, isOnline, walletActionLoading, fetchMyAccount, fetchMyWallet, wallet, walletSummary]
  );

  const withdrawWallet = useCallback(
    async (amount, { idempotencyKey } = {}) => {
      if (!isDemoMode) {
        if (!isOnline) {
          throw new Error('Internet connectivity is required to withdraw from the offline wallet.');
        }
        if (walletActionLoading) {
          throw new Error('A wallet operation is already in progress.');
        }
        setWalletActionLoading(true);
        try {
          const tx = await walletApi.withdrawWallet({
            amount,
            idempotencyKey: idempotencyKey || generateIdempotencyKey(),
          });
          await Promise.all([fetchMyAccount(), fetchMyWallet()]);
          return mapBackendWalletTransaction(tx);
        } finally {
          setWalletActionLoading(false);
        }
      }
      const num = Number(amount);
      if (!walletSummary) throw new Error('Wallet state is unavailable.');
      if (num > walletSummary.availableBalance) {
        throw new Error(
          `Cannot withdraw more than available balance (₹${walletSummary.availableBalance.toFixed(2)}). Reserved funds are locked by active authorizations.`
        );
      }

      const nextState = {
        ...wallet,
        mainAccountBalance: Number((wallet.mainAccountBalance + num).toFixed(2)),
        walletBalance: Number((wallet.walletBalance - num).toFixed(2)),
      };
      await saveWalletState(nextState);
      setWallet(nextState);

      const entry = {
        id: `LED-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        type: 'WITHDRAW',
        amount: num,
        direction: 'DEBIT',
        description: 'Withdrawn to Main Account (Demo)',
        status: 'SETTLED',
        balanceAfter: nextState.walletBalance,
        createdAt: Date.now(),
        isDemo: true,
      };
      await addWalletLedgerEntry(entry);
      setLedger((prev) => [entry, ...prev]);
      return entry;
    },
    [isDemoMode, isOnline, walletActionLoading, fetchMyAccount, fetchMyWallet, wallet, walletSummary]
  );

  // Offline Authorization CRUD (Demo Mode local simulation vs Real Backend API)
  const createOfflineAuthorization = useCallback(
    async ({ deviceIdentifier, amount, expiryHours, expiresAt }) => {
      if (!isDemoMode) {
        if (!isOnline) {
          throw new Error('Internet connectivity is required to create an offline authorization.');
        }
        if (authActionLoading) {
          throw new Error('An authorization operation is already in progress.');
        }
        const computedExpiry =
          expiresAt || toLocalDateTimeString(new Date(Date.now() + Number(expiryHours) * 3600000));

        setAuthActionLoading(true);
        try {
          const created = await authorizationApi.createAuthorization({
            amount,
            expiresAt: computedExpiry,
            deviceIdentifier,
          });
          await Promise.all([fetchMyAuthorizations(), fetchMyWallet()]);
          return created;
        } finally {
          setAuthActionLoading(false);
        }
      }
      const num = Number(amount);
      if (!walletSummary) throw new Error('Wallet state unavailable.');
      if (num > walletSummary.availableBalance) {
        throw new Error(
          `Insufficient available offline balance (₹${walletSummary.availableBalance.toFixed(2)}).`
        );
      }
      const device = devices.find((d) => d.deviceIdentifier === deviceIdentifier);
      if (!device || device.status !== 'ACTIVE') {
        throw new Error('Select an ACTIVE registered device.');
      }

      const auth = {
        authorizationId: crypto.randomUUID(),
        deviceIdentifier,
        deviceName: device.deviceName,
        authorizedAmount: num,
        remainingAmount: num,
        createdAt: Date.now(),
        expiresAt: Date.now() + Number(expiryHours) * 3600000,
        status: 'ACTIVE',
        isDemo: true,
      };
      await saveAuthorization(auth);
      setAuthorizations((prev) => [auth, ...prev]);
      return auth;
    },
    [isDemoMode, isOnline, authActionLoading, fetchMyAuthorizations, fetchMyWallet, walletSummary, devices]
  );

  const revokeOfflineAuthorization = useCallback(
    async (authorizationId) => {
      if (!isDemoMode) {
        if (!isOnline) {
          throw new Error('Internet connectivity is required to revoke an offline authorization.');
        }
        if (authActionLoading) {
          throw new Error('An authorization operation is already in progress.');
        }
        setAuthActionLoading(true);
        try {
          const revoked = await authorizationApi.revokeAuthorization(authorizationId);
          await Promise.all([fetchMyAuthorizations(), fetchMyWallet()]);
          return revoked;
        } finally {
          setAuthActionLoading(false);
        }
      }
      const target = authorizations.find((a) => a.authorizationId === authorizationId);
      if (!target) throw new Error('Authorization not found.');
      const updated = { ...target, status: 'REVOKED', revokedAt: Date.now() };
      await saveAuthorization(updated);
      setAuthorizations((prev) =>
        prev.map((a) => (a.authorizationId === authorizationId ? updated : a))
      );
      return updated;
    },
    [isDemoMode, isOnline, authActionLoading, fetchMyAuthorizations, fetchMyWallet, authorizations]
  );

  const consumeAuthorizationLocally = useCallback(
    async (authorizationId, amount) => {
      if (!isDemoMode) return;
      const target = authorizations.find((a) => a.authorizationId === authorizationId);
      if (!target) return;
      const nextRemaining = Number(Math.max(0, Number(target.remainingAmount) - Number(amount)).toFixed(2));
      const updated = {
        ...target,
        remainingAmount: nextRemaining,
        status: nextRemaining <= 0 ? 'EXHAUSTED' : computeAuthStatus(target),
      };
      await saveAuthorization(updated);
      setAuthorizations((prev) =>
        prev.map((a) => (a.authorizationId === authorizationId ? updated : a))
      );
    },
    [isDemoMode, authorizations]
  );

  // Device Management (Account-scoped ECDSA P-256 non-extractable keys + real API when authenticated)
  const registerCurrentBrowserDevice = useCallback(
    async (deviceName) => {
      if (!accountKey) {
        throw new Error('Authenticated account email is required to register a device.');
      }
      if (devicesLoading) {
        throw new Error('A device operation is already in progress.');
      }
      if (!isDemoMode && currentDevice?.status === 'ACTIVE') {
        throw new Error(
          'This browser is already registered as an ACTIVE device. Revoke it before registering again.'
        );
      }
      setDevicesLoading(true);
      setDevicesError('');
      try {
        let keyPair = await getDeviceKeyPair(accountKey);
        if (!keyPair) {
          keyPair = await generateDeviceKeyPair();
          await saveDeviceKeyPair(accountKey, keyPair);
          setHasLocalKeyPair(true);
        }

        const publicKeyJson = await exportDevicePublicKey(keyPair.publicKey);
        let deviceResponse;

        if (isDemoMode) {
          deviceResponse = {
            deviceIdentifier: `DEV-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
            deviceName: deviceName.trim(),
            status: 'ACTIVE',
            publicKeyRegistered: true,
            keyAlgorithm: 'ECDSA P-256',
            registeredAt: Date.now(),
            isCurrentDevice: true,
            isDemo: true,
          };
          await saveDemoDevice(deviceResponse);
          await saveSenderPublicKey({
            deviceIdentifier: deviceResponse.deviceIdentifier,
            publicKey: publicKeyJson,
            status: 'ACTIVE',
          });
          setCachedPublicKeys(await getAllCachedSenderPublicKeys());
          setDevices((prev) => [
            deviceResponse,
            ...prev.filter((d) => d.deviceIdentifier !== deviceResponse.deviceIdentifier),
          ]);
        } else {
          if (!isOnline) {
            throw new Error('Internet connectivity is required to register this device with the backend.');
          }
          deviceResponse = await deviceApi.registerDevice({
            deviceName,
            publicKey: publicKeyJson,
          });
          await saveSenderPublicKey({
            deviceIdentifier: deviceResponse.deviceIdentifier,
            publicKey: publicKeyJson,
            status: deviceResponse.status || 'ACTIVE',
          });
          setCachedPublicKeys(await getAllCachedSenderPublicKeys());
          setDevices((prev) => [
            { ...deviceResponse, isCurrentDevice: true, publicKeyRegistered: true },
            ...prev.filter((d) => d.deviceIdentifier !== deviceResponse.deviceIdentifier),
          ]);
        }

        await saveDeviceInfo(accountKey, deviceResponse);
        setCurrentDevice(deviceResponse);
        return deviceResponse;
      } catch (err) {
        setDevicesError(err?.message || 'Device registration failed.');
        throw err;
      } finally {
        setDevicesLoading(false);
      }
    },
    [accountKey, isDemoMode, isOnline, devicesLoading, currentDevice]
  );

  const refreshDevices = useCallback(async () => {
    setDevicesLoading(true);
    setDevicesError('');
    try {
      if (isDemoMode) {
        const demoDevs = await getDemoDevices();
        const localDev = accountKey ? await getDeviceInfo(accountKey) : null;
        const merged = localDev
          ? [
              { ...localDev, isCurrentDevice: true, keyAlgorithm: 'ECDSA P-256' },
              ...demoDevs.filter((d) => d.deviceIdentifier !== localDev.deviceIdentifier),
            ]
          : demoDevs;
        setDevices(merged);
        setCurrentDevice(localDev);
        return merged;
      }
      const list = await deviceApi.getMyDevices();
      const localDev = accountKey ? await getDeviceInfo(accountKey) : null;

      // Only mark local device as current if its identifier appears in THIS user's backend device list
      const matched = localDev
        ? list.find((d) => d.deviceIdentifier === localDev.deviceIdentifier)
        : null;

      const enriched = list.map((d) => ({
        ...d,
        publicKeyRegistered:
          matched?.deviceIdentifier === d.deviceIdentifier ? true : null,
        isCurrentDevice: matched?.deviceIdentifier === d.deviceIdentifier,
      }));
      setDevices(enriched);

      if (matched && localDev) {
        const syncedLocal = {
          ...localDev,
          deviceName: matched.deviceName || localDev.deviceName,
          status: matched.status || localDev.status,
          registeredAt: matched.registeredAt || localDev.registeredAt,
        };
        if (syncedLocal.status !== localDev.status || syncedLocal.deviceName !== localDev.deviceName) {
          await saveDeviceInfo(accountKey, syncedLocal);
        }
        setCurrentDevice(syncedLocal);
      } else {
        // Unregistered for this authenticated account (never auto-revoke backend devices or delete legacy records)
        setCurrentDevice(null);
      }

      return enriched;
    } catch (err) {
      setDevicesError(err?.message || 'Unable to load registered devices.');
      throw err;
    } finally {
      setDevicesLoading(false);
    }
  }, [isDemoMode, accountKey]);

  // Verify account-scoped device ownership against backend list whenever account changes or reconnects
  useEffect(() => {
    if (isAuthenticated && !isDemoMode && isOnline && accountKey) {
      refreshDevices().catch(() => {
        // Error surfaced through devicesError
      });
    }
  }, [isAuthenticated, isDemoMode, isOnline, accountKey, refreshDevices]);

  const revokeDeviceById = useCallback(
    async (deviceIdentifier) => {
      if (devicesLoading) {
        throw new Error('A device operation is already in progress.');
      }
      setDevicesLoading(true);
      setDevicesError('');
      try {
        if (isDemoMode) {
          const target = devices.find((d) => d.deviceIdentifier === deviceIdentifier);
          if (target) {
            const updated = { ...target, status: 'REVOKED', revokedAt: Date.now() };
            await saveDemoDevice(updated);
            setDevices((prev) =>
              prev.map((d) => (d.deviceIdentifier === deviceIdentifier ? updated : d))
            );
          }
          if (currentDevice?.deviceIdentifier === deviceIdentifier && accountKey) {
            const updatedLocal = { ...currentDevice, status: 'REVOKED' };
            await saveDeviceInfo(accountKey, updatedLocal);
            setCurrentDevice(updatedLocal);
          }
        } else {
          if (!isOnline) {
            throw new Error('Internet connectivity is required to revoke a device.');
          }
          await deviceApi.revokeDevice(deviceIdentifier);

          if (currentDevice?.deviceIdentifier === deviceIdentifier && accountKey) {
            const updatedLocal = { ...currentDevice, status: 'REVOKED' };
            await saveDeviceInfo(accountKey, updatedLocal);
            setCurrentDevice(updatedLocal);
          }

          await Promise.allSettled([
            refreshDevices(),
            fetchMyAuthorizations(),
            fetchMyWallet(),
          ]);
        }
      } catch (err) {
        setDevicesError(err?.message || 'Failed to revoke device.');
        throw err;
      } finally {
        setDevicesLoading(false);
      }
    },
    [
      accountKey,
      isDemoMode,
      isOnline,
      devicesLoading,
      devices,
      currentDevice,
      refreshDevices,
      fetchMyAuthorizations,
      fetchMyWallet,
    ]
  );

  // Payment storage helpers
  const recordSentPaymentLocally = useCallback(
    async (signedPacket, { authorizationId } = {}) => {
      await savePendingPayment(signedPacket, {
        direction: 'SENT',
        verificationStatus: 'LOCALLY_VERIFIED',
        keySource: 'LOCAL_PRIVATE_KEY',
        isDemo: isDemoMode,
      });
      if (authorizationId && isDemoMode) {
        await consumeAuthorizationLocally(authorizationId, signedPacket.amount);
      }
      setPendingPayments(await getPendingPayments());
    },
    [isDemoMode, consumeAuthorizationLocally]
  );

  const acceptReceivedPaymentLocally = useCallback(
    async (signedPacket, { keySource } = {}) => {
      await savePendingPayment(signedPacket, {
        direction: 'RECEIVED',
        verificationStatus: 'LOCALLY_VERIFIED',
        keySource: keySource || 'CACHED',
        isDemo: isDemoMode,
      });
      setPendingPayments(await getPendingPayments());
    },
    [isDemoMode]
  );

  const rejectReceivedPaymentLocally = useCallback(async (packet, reason) => {
    await saveRejectedPayment(packet, reason);
    setRejectedPayments(await getRejectedPayments());
  }, []);

  const cachePublicKey = useCallback(async (info) => {
    await saveSenderPublicKey(info);
    setCachedPublicKeys(await getAllCachedSenderPublicKeys());
  }, []);

  // Manual-only synchronization (NEVER called automatically on reconnect)
  const triggerManualSync = useCallback(async () => {
    const result = await syncService.syncPendingPayments({
      payments: pendingPayments,
      isOnline,
      isDemoMode,
      onDemoSettle: async (payment) => {
        if (payment.direction === 'SENT' && wallet) {
          const amt = Number(payment.amount);
          const nextBal = Number(Math.max(0, Number(wallet.walletBalance) - amt).toFixed(2));
          const nextWallet = { ...wallet, walletBalance: nextBal };
          await saveWalletState(nextWallet);
          setWallet(nextWallet);
          await addWalletLedgerEntry({
            id: `LED-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
            type: 'OFFLINE_SETTLEMENT',
            amount: amt,
            direction: 'DEBIT',
            description: `Settled offline payment to ${payment.receiverAccountNumber} (Demo)`,
            status: 'SETTLED',
            balanceAfter: nextBal,
            createdAt: Date.now(),
            isDemo: true,
          });
        }
      },
    });

    const [updatedPending, updatedLedger, updatedSyncs] = await Promise.all([
      getPendingPayments(),
      getWalletLedgerEntries(),
      getSyncHistoryEntries(),
    ]);
    setPendingPayments(updatedPending);
    if (isDemoMode) {
      setLedger(updatedLedger);
    } else if (result.settled > 0 || result.rejected > 0) {
      await Promise.allSettled([
        fetchMyAccount(),
        fetchMyWallet(),
        fetchMyAuthorizations(),
        fetchAndReconcilePaymentHistory(),
      ]);
    }
    setSyncHistory(updatedSyncs);
    return result;
  }, [
    pendingPayments,
    isOnline,
    isDemoMode,
    wallet,
    fetchMyAccount,
    fetchMyWallet,
    fetchMyAuthorizations,
    fetchAndReconcilePaymentHistory,
  ]);

  // Combined transaction history view (preserves original local signed packets; merges backend rows)
  const allTransactions = useMemo(() => {
    const mappedBackend = isDemoMode
      ? []
      : backendPaymentHistory.map((tx) => {
          const isSent =
            account?.accountNumber && tx.senderAccountNumber === account.accountNumber;
          const serverStatus = String(tx.status || '').toUpperCase();
          return {
            paymentId: tx.paymentId || tx.transactionReference || `TX-${tx.transactionId}`,
            transactionReference: tx.transactionReference,
            senderAccount: tx.senderAccountNumber,
            senderDeviceIdentifier: tx.senderAccountNumber,
            receiverAccountNumber: tx.receiverAccountNumber,
            amount: tx.amount !== null ? tx.amount.toFixed(2) : '0.00',
            currency: 'INR',
            createdAt: tx.createdAt,
            settledAt: tx.completedAt,
            status:
              serverStatus === 'SUCCESS'
                ? 'SETTLED'
                : serverStatus === 'FAILED'
                  ? 'REJECTED'
                  : 'PENDING',
            direction: isSent ? 'SENT' : 'RECEIVED',
            verificationStatus: 'BACKEND_CONFIRMED',
            isDemo: false,
          };
        });

    const combined = [...pendingPayments, ...rejectedPayments, ...mappedBackend, ...historicalDemoTxns];
    const seen = new Set();
    const deduped = [];
    for (const tx of combined) {
      const key = tx?.paymentId || tx?.transactionReference;
      if (key && !seen.has(key)) {
        seen.add(key);
        deduped.push(tx);
      }
    }
    deduped.sort(
      (a, b) =>
        new Date(b.receivedAt || b.createdAt || 0).getTime() -
        new Date(a.receivedAt || a.createdAt || 0).getTime()
    );
    return deduped;
  }, [pendingPayments, rejectedPayments, backendPaymentHistory, historicalDemoTxns, isDemoMode, account]);

  const pendingIncomingCount = useMemo(
    () =>
      pendingPayments.filter(
          (p) => p.status === 'PENDING' && p.direction === 'RECEIVED'
      ).length,
    [pendingPayments]
  );

  const pendingOutgoingCount = useMemo(
    () => pendingPayments.filter((p) => p.status === 'PENDING' && p.direction === 'SENT').length,
    [pendingPayments]
  );

  // Sync badge reflects only incoming RECEIVED packets eligible for POST /offline-payments/sync
  const pendingSyncCount = pendingIncomingCount;

  const value = useMemo(
    () => ({
      hydrating,
      storageError,
      walletSummary,
      walletLoading,
      walletError,
      walletNotFound,
      walletLimits,
      walletActionLoading,
      refreshWallet: fetchMyWallet,
      createMyWallet,
      account,
      accountLoading,
      accountError,
      refreshAccount: fetchMyAccount,
      ledger,
      authorizations: normalizedAuthorizations,
      authorizationsLoading,
      authorizationsError,
      authActionLoading,
      refreshAuthorizations: fetchMyAuthorizations,
      paymentHistoryLoading,
      paymentHistoryError,
      refreshPaymentHistory: fetchAndReconcilePaymentHistory,
      pendingPayments,
      rejectedPayments,
      allTransactions,
      pendingSyncCount,
      pendingIncomingCount,
      pendingOutgoingCount,
      syncHistory,
      accountKey,
      currentDevice,
      hasLocalKeyPair,
      devices,
      cachedPublicKeys,
      devicesLoading,
      devicesError,
      hydrateFromIndexedDb,
      loadWallet,
      withdrawWallet,
      createOfflineAuthorization,
      revokeOfflineAuthorization,
      registerCurrentBrowserDevice,
      refreshDevices,
      revokeDeviceById,
      recordSentPaymentLocally,
      acceptReceivedPaymentLocally,
      rejectReceivedPaymentLocally,
      cachePublicKey,
      triggerManualSync,
    }),
    [
      hydrating,
      storageError,
      walletSummary,
      walletLoading,
      walletError,
      walletNotFound,
      walletLimits,
      walletActionLoading,
      fetchMyWallet,
      createMyWallet,
      account,
      accountLoading,
      accountError,
      fetchMyAccount,
      ledger,
      normalizedAuthorizations,
      authorizationsLoading,
      authorizationsError,
      authActionLoading,
      fetchMyAuthorizations,
      paymentHistoryLoading,
      paymentHistoryError,
      fetchAndReconcilePaymentHistory,
      pendingPayments,
      rejectedPayments,
      allTransactions,
      pendingSyncCount,
      pendingIncomingCount,
      pendingOutgoingCount,
      syncHistory,
      accountKey,
      currentDevice,
      hasLocalKeyPair,
      devices,
      cachedPublicKeys,
      devicesLoading,
      devicesError,
      hydrateFromIndexedDb,
      loadWallet,
      withdrawWallet,
      createOfflineAuthorization,
      revokeOfflineAuthorization,
      registerCurrentBrowserDevice,
      refreshDevices,
      revokeDeviceById,
      recordSentPaymentLocally,
      acceptReceivedPaymentLocally,
      rejectReceivedPaymentLocally,
      cachePublicKey,
      triggerManualSync,
    ]
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error('useWallet must be used inside WalletProvider');
  return ctx;
}
