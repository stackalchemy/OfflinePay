/**
 * Clearly isolated Demonstration Mode seed data & helpers.
 *
 * IMPORTANT:
 * None of these values represent real financial accounts or live backend records.
 * They are ONLY loaded when the user explicitly enters Demonstration Mode or when
 * previewing features whose Spring Boot API endpoints are pending confirmation.
 */

export const DEMO_USER = {
  id: 'USR-DEMO-1001',
  fullName: 'Aarav Sharma',
  email: 'aarav.sharma@offlinepay.demo',
  phoneNumber: '9876543210',
  accountNumber: 'OFP-4820-9104-7732',
  role: 'USER',
  status: 'ACTIVE',
  kycStatus: 'VERIFIED_DEMO',
  isDemo: true,
};

export const DEMO_WALLET_DEFAULTS = {
  mainAccountBalance: 42500.0,
  walletBalance: 8500.0,
  maxWalletBalance: 25000.0,
  maxTransactionLimit: 5000.0,
  walletStatus: 'ACTIVE',
  currency: 'INR',
  isDemo: true,
};

export function createSeedLedger() {
  const now = Date.now();
  const day = 86400000;
  return [
    {
      id: 'LED-DEMO-001',
      type: 'LOAD',
      amount: 10000.0,
      direction: 'CREDIT',
      description: 'Loaded from Main Account (Demo)',
      status: 'SETTLED',
      balanceAfter: 10000.0,
      createdAt: now - day * 6,
      isDemo: true,
    },
    {
      id: 'LED-DEMO-002',
      type: 'OFFLINE_SETTLEMENT',
      amount: 750.0,
      direction: 'DEBIT',
      description: 'Metro Transit Pass — Settled (Demo)',
      status: 'SETTLED',
      balanceAfter: 9250.0,
      createdAt: now - day * 4,
      isDemo: true,
    },
    {
      id: 'LED-DEMO-003',
      type: 'OFFLINE_SETTLEMENT',
      amount: 450.0,
      direction: 'DEBIT',
      description: 'Campus Cafeteria QR Payment (Demo)',
      status: 'SETTLED',
      balanceAfter: 8800.0,
      createdAt: now - day * 2,
      isDemo: true,
    },
    {
      id: 'LED-DEMO-004',
      type: 'WITHDRAW',
      amount: 300.0,
      direction: 'DEBIT',
      description: 'Withdrawn to Main Account (Demo)',
      status: 'SETTLED',
      balanceAfter: 8500.0,
      createdAt: now - day * 1,
      isDemo: true,
    },
  ];
}

export function createSeedHistoricalTransactions() {
  const now = Date.now();
  const day = 86400000;
  return [
    {
      paymentId: '7f9a21b4-3c0e-4d19-9a11-8e2f0a11b201',
      packetVersion: 1,
      senderDeviceIdentifier: 'DEV-DEMO-PRIMARY',
      senderAccount: 'OFP-4820-9104-7732',
      receiverAccountNumber: 'OFP-9001-3342-1120',
      receiverLabel: 'Metro Transit Hub',
      authorizationId: 'AUTH-DEMO-901',
      amount: '750.00',
      currency: 'INR',
      createdAt: now - day * 4,
      expiresAt: now - day * 4 + 3600000,
      status: 'SETTLED',
      verificationStatus: 'LOCALLY_VERIFIED',
      syncStatus: 'SETTLED',
      direction: 'SENT',
      isDemo: true,
    },
    {
      paymentId: '3c1d9e52-77ab-4f08-8824-5c9b2e44d302',
      packetVersion: 1,
      senderDeviceIdentifier: 'DEV-DEMO-PRIMARY',
      senderAccount: 'OFP-4820-9104-7732',
      receiverAccountNumber: 'OFP-7740-1829-6654',
      receiverLabel: 'Campus Cafeteria',
      authorizationId: 'AUTH-DEMO-901',
      amount: '450.00',
      currency: 'INR',
      createdAt: now - day * 2,
      expiresAt: now - day * 2 + 3600000,
      status: 'SETTLED',
      verificationStatus: 'LOCALLY_VERIFIED',
      syncStatus: 'SETTLED',
      direction: 'SENT',
      isDemo: true,
    },
    {
      paymentId: '9e82f4a1-12cd-4a51-b933-4a7d6f88c303',
      packetVersion: 1,
      senderDeviceIdentifier: 'DEV-PEER-204',
      senderAccount: 'OFP-5510-6290-3011',
      receiverAccountNumber: 'OFP-4820-9104-7732',
      receiverLabel: 'Priya Nair (Peer)',
      authorizationId: 'AUTH-PEER-204',
      amount: '1200.00',
      currency: 'INR',
      createdAt: now - day * 1 + 7200000,
      expiresAt: now + day * 2,
      status: 'SETTLED',
      verificationStatus: 'LOCALLY_VERIFIED',
      syncStatus: 'SETTLED',
      direction: 'RECEIVED',
      isDemo: true,
    },
  ];
}

export function createSeedAuthorizations(primaryDeviceId = null) {
  const now = Date.now();
  const day = 86400000;
  return [
    ...(primaryDeviceId
      ? [
          {
            authorizationId: 'AUTH-DEMO-PRIMARY',
            deviceIdentifier: primaryDeviceId,
            deviceName: 'Current Browser Device',
            authorizedAmount: 3000.0,
            remainingAmount: 2450.0,
            createdAt: now - day * 2,
            expiresAt: now + day * 5,
            status: 'ACTIVE',
            isDemo: true,
          },
        ]
      : []),
    {
      authorizationId: 'AUTH-DEMO-EXPIRED',
      deviceIdentifier: 'DEV-DEMO-TABLET',
      deviceName: 'iPad Field Terminal (Demo)',
      authorizedAmount: 1500.0,
      remainingAmount: 800.0,
      createdAt: now - day * 10,
      expiresAt: now - day * 3,
      status: 'EXPIRED',
      isDemo: true,
    },
    {
      authorizationId: 'AUTH-DEMO-EXHAUSTED',
      deviceIdentifier: 'DEV-DEMO-PHONE',
      deviceName: 'Pixel 8 Wallet (Demo)',
      authorizedAmount: 1000.0,
      remainingAmount: 0.0,
      createdAt: now - day * 8,
      expiresAt: now + day * 2,
      status: 'EXHAUSTED',
      isDemo: true,
    },
    {
      authorizationId: 'AUTH-DEMO-REVOKED',
      deviceIdentifier: 'DEV-DEMO-OLD',
      deviceName: 'Legacy Chrome Browser (Demo)',
      authorizedAmount: 2000.0,
      remainingAmount: 1700.0,
      createdAt: now - day * 14,
      expiresAt: now + day * 1,
      status: 'REVOKED',
      revokedAt: now - day * 5,
      isDemo: true,
    },
  ];
}

export function createSeedDemoDevices() {
  const now = Date.now();
  const day = 86400000;
  return [
    {
      deviceIdentifier: 'DEV-DEMO-TABLET',
      deviceName: 'iPad Field Terminal (Demo)',
      status: 'ACTIVE',
      publicKeyRegistered: true,
      keyAlgorithm: 'ECDSA P-256',
      registeredAt: now - day * 12,
      isCurrentDevice: false,
      isDemo: true,
    },
    {
      deviceIdentifier: 'DEV-DEMO-OLD',
      deviceName: 'Legacy Chrome Browser (Demo)',
      status: 'REVOKED',
      publicKeyRegistered: true,
      keyAlgorithm: 'ECDSA P-256',
      registeredAt: now - day * 30,
      revokedAt: now - day * 5,
      isCurrentDevice: false,
      isDemo: true,
    },
  ];
}

export const DEMO_ADMIN_DATA = {
  summary: {
    totalUsers: 148,
    activeAccounts: 142,
    totalWalletFloat: 482650.0,
    totalReservedFloat: 129400.0,
    activeDevices: 194,
    revokedDevices: 17,
    activeAuthorizations: 86,
    pendingSyncPayments: 23,
    settledPayments: 1284,
    rejectedPayments: 14,
  },
  users: [
    { id: 'USR-101', name: 'Aarav Sharma', email: 'aarav.sharma@offlinepay.demo', accountNumber: 'OFP-4820-9104-7732', role: 'USER', status: 'ACTIVE', walletBalance: 8500, reserved: 2450 },
    { id: 'USR-102', name: 'Priya Nair', email: 'priya.nair@offlinepay.demo', accountNumber: 'OFP-5510-6290-3011', role: 'USER', status: 'ACTIVE', walletBalance: 14200, reserved: 4000 },
    { id: 'USR-103', name: 'Rohan Mehta', email: 'rohan.mehta@offlinepay.demo', accountNumber: 'OFP-7740-1829-6654', role: 'USER', status: 'ACTIVE', walletBalance: 6350, reserved: 1200 },
    { id: 'USR-104', name: 'Ananya Verma', email: 'ananya.verma@offlinepay.demo', accountNumber: 'OFP-9001-3342-1120', role: 'ADMIN', status: 'ACTIVE', walletBalance: 19800, reserved: 5000 },
    { id: 'USR-105', name: 'Kabir Patel', email: 'kabir.patel@offlinepay.demo', accountNumber: 'OFP-3382-7721-4409', role: 'USER', status: 'SUSPENDED', walletBalance: 920, reserved: 0 },
  ],
  activitySeries: [
    { day: 'Mon', settled: 142, pending: 4, rejected: 1, volume: 48200 },
    { day: 'Tue', settled: 168, pending: 6, rejected: 2, volume: 53400 },
    { day: 'Wed', settled: 195, pending: 3, rejected: 1, volume: 61800 },
    { day: 'Thu', settled: 174, pending: 5, rejected: 3, volume: 55900 },
    { day: 'Fri', settled: 221, pending: 8, rejected: 2, volume: 74500 },
    { day: 'Sat', settled: 204, pending: 4, rejected: 3, volume: 68100 },
    { day: 'Sun', settled: 180, pending: 2, rejected: 2, volume: 59300 },
  ],
};

export const DEMO_CONTACTS = [
  { name: 'Priya Nair', accountNumber: 'OFP-5510-6290-3011', tag: 'Peer' },
  { name: 'Campus Cafeteria', accountNumber: 'OFP-7740-1829-6654', tag: 'Merchant' },
  { name: 'Metro Transit Hub', accountNumber: 'OFP-9001-3342-1120', tag: 'Transit' },
  { name: 'University Bookstore', accountNumber: 'OFP-6612-0934-5501', tag: 'Merchant' },
];
