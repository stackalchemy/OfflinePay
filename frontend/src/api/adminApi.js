import { axiosClient } from './axiosClient';

/**
 * Admin API — Confirmed Spring Boot Endpoints (ROLE_ADMIN)
 *
 * Base path: /admin (under VITE_API_BASE_URL, e.g. http://localhost:8080/api/v1)
 * Read endpoints:
 * - GET    /admin/overview                         -> AdminOverviewResponseDTO
 * - GET    /admin/users?page=0&size=20             -> Page<AdminUserSummaryDTO>
 * - GET    /admin/users/{userId}                   -> UserProfileResponse
 * - GET    /admin/accounts/{accountId}             -> AccountCreateResponseDTO
 * - GET    /admin/transactions?page=0&size=20      -> Page<AdminTransactionSummaryDTO>
 * - GET    /admin/devices?page=0&size=20           -> Page<AdminDeviceSummaryDTO>
 * - GET    /admin/authorizations?page=0&size=20    -> Page<AdminAuthorizationSummaryDTO>
 *
 * Management endpoints:
 * - PATCH  /admin/users/{userId}                   -> UserProfileResponse
 * - PATCH  /admin/users/{userId}/deactivate        -> String
 * - PATCH  /admin/accounts/{accountId}/block       -> AccountCreateResponseDTO
 * - PATCH  /admin/accounts/{accountId}/unblock     -> AccountCreateResponseDTO
 * - PATCH  /admin/accounts/{accountId}/close       -> AccountCreateResponseDTO
 * - POST   /admin/accounts/fund                    -> AccountCreateResponseDTO
 * - DELETE /admin/authorizations/{authorizationId} -> OfflineAuthorizationResponseDTO
 * - DELETE /admin/devices/{deviceIdentifier}       -> DeviceRegistrationResponseDTO
 *
 * Security: Frontend role checks are strictly for UI visibility.
 * Backend Spring Security (/api/v1/admin/** -> hasRole("ADMIN")) remains authoritative.
 */
export const ADMIN_API_STATUS = {
  confirmed: true,
  note: 'Integrated with read and management /api/v1/admin/** endpoints.',
};

function toFiniteNumber(value, fallback = 0) {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function toNullableNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function normalizeUserProfileDto(data) {
  if (!data || typeof data !== 'object') return null;
  return {
    id: data.id ?? null,
    fullName: data.fullName ?? '',
    email: data.email ?? '',
    phoneNumber: data.phoneNumber ?? '',
    status: data.status ?? null,
    createdAt: data.createdAt ?? null,
  };
}

function normalizeAccountDto(data) {
  if (!data || typeof data !== 'object') return null;
  return {
    id: data.id ?? data.Id ?? null,
    accountNumber: data.accountNumber ?? null,
    balance: toNullableNumber(data.balance),
    status: data.status ?? null,
    createdAt: data.createdAt ?? null,
    userId: data.userId ?? null,
  };
}

function normalizeDeviceDto(data) {
  if (!data || typeof data !== 'object') return null;
  return {
    deviceIdentifier: data.deviceIdentifier ?? null,
    deviceName: data.deviceName ?? null,
    ownerId: data.ownerId ?? null,
    ownerEmail: data.ownerEmail ?? null,
    status: data.status ?? null,
    registeredAt: data.registeredAt ?? null,
  };
}

function normalizeAuthorizationDto(data) {
  if (!data || typeof data !== 'object') return null;
  return {
    authorizationId: data.authorizationId ?? null,
    deviceIdentifier: data.deviceIdentifier ?? null,
    ownerId: data.ownerId ?? null,
    ownerEmail: data.ownerEmail ?? null,
    authorizedAmount: toNullableNumber(data.authorizedAmount),
    remainingAmount: toNullableNumber(data.remainingAmount),
    status: data.status ?? null,
    createdAt: data.createdAt ?? null,
    expiresAt: data.expiresAt ?? null,
  };
}

function normalizePage(data, fallbackPage = 0, fallbackSize = 20, mapItem = (x) => x) {
  const payload = data && typeof data === 'object' ? data : {};
  const rawContent = Array.isArray(payload.content) ? payload.content : [];
  const pageMeta = payload.page && typeof payload.page === 'object' ? payload.page : payload;
  const totalElements = toFiniteNumber(pageMeta.totalElements, rawContent.length);
  const size = toFiniteNumber(pageMeta.size, fallbackSize);
  const totalPages = Math.max(
    0,
    toFiniteNumber(pageMeta.totalPages, size > 0 ? Math.ceil(totalElements / size) : 0)
  );
  const number = toFiniteNumber(pageMeta.number, fallbackPage);

  return {
    content: rawContent.map(mapItem),
    totalElements,
    totalPages,
    number,
    size,
    first: typeof payload.first === 'boolean' ? payload.first : number <= 0,
    last:
      typeof payload.last === 'boolean'
        ? payload.last
        : totalPages === 0 || number >= totalPages - 1,
  };
}

export const adminApi = {
  async getOverview() {
    const response = await axiosClient.get('/admin/overview');
    const data = response.data || {};
    return {
      totalUsers: toFiniteNumber(data.totalUsers),
      activeUsers: toFiniteNumber(data.activeUsers),
      activeAccounts: toFiniteNumber(data.activeAccounts),
      blockedAccounts: toFiniteNumber(data.blockedAccounts),
      totalWalletFloat: toFiniteNumber(data.totalWalletFloat),
      totalReservedFloat: toFiniteNumber(data.totalReservedFloat),
      activeDevices: toFiniteNumber(data.activeDevices),
      revokedDevices: toFiniteNumber(data.revokedDevices),
      activeAuthorizations: toFiniteNumber(data.activeAuthorizations),
      pendingPayments: toFiniteNumber(data.pendingPayments),
      successPayments: toFiniteNumber(data.successPayments),
      failedPayments: toFiniteNumber(data.failedPayments),
    };
  },

  async getUsers({ page = 0, size = 20 } = {}) {
    const response = await axiosClient.get('/admin/users', { params: { page, size } });
    return normalizePage(response.data, page, size, (u) => ({
      id: u.id ?? null,
      fullName: u.fullName ?? null,
      email: u.email ?? null,
      phoneNumber: u.phoneNumber ?? null,
      role: u.role ?? null,
      status: u.status ?? null,
      createdAt: u.createdAt ?? null,
      accountId: u.accountId ?? null,
      accountNumber: u.accountNumber ?? null,
      accountStatus: u.accountStatus ?? null,
      accountBalance: toNullableNumber(u.accountBalance),
      walletBalance: toNullableNumber(u.walletBalance),
      reservedBalance: toNullableNumber(u.reservedBalance),
    }));
  },

  async getUserById(userId) {
    const response = await axiosClient.get(`/admin/users/${encodeURIComponent(userId)}`);
    return normalizeUserProfileDto(response.data);
  },

  async updateUser(userId, payload = {}) {
    const body = {};
    if (payload.fullName !== undefined && String(payload.fullName).trim() !== '') {
      body.fullName = String(payload.fullName).trim();
    }
    if (payload.email !== undefined && String(payload.email).trim() !== '') {
      body.email = String(payload.email).trim();
    }
    if (payload.phoneNumber !== undefined && String(payload.phoneNumber).trim() !== '') {
      body.phoneNumber = String(payload.phoneNumber).trim();
    }
    const response = await axiosClient.patch(`/admin/users/${encodeURIComponent(userId)}`, body);
    return normalizeUserProfileDto(response.data);
  },

  async deactivateUser(userId) {
    const response = await axiosClient.patch(
      `/admin/users/${encodeURIComponent(userId)}/deactivate`
    );
    return typeof response.data === 'string' && response.data.trim()
      ? response.data.trim()
      : 'User deactivated.';
  },

  async getAccountById(accountId) {
    const response = await axiosClient.get(`/admin/accounts/${encodeURIComponent(accountId)}`);
    return normalizeAccountDto(response.data);
  },

  async blockAccount(accountId) {
    const response = await axiosClient.patch(
      `/admin/accounts/${encodeURIComponent(accountId)}/block`
    );
    return normalizeAccountDto(response.data);
  },

  async unblockAccount(accountId) {
    const response = await axiosClient.patch(
      `/admin/accounts/${encodeURIComponent(accountId)}/unblock`
    );
    return normalizeAccountDto(response.data);
  },

  async closeAccount(accountId) {
    const response = await axiosClient.patch(
      `/admin/accounts/${encodeURIComponent(accountId)}/close`
    );
    return normalizeAccountDto(response.data);
  },

  async fundAccount({ accountId, amount }) {
    const response = await axiosClient.post('/admin/accounts/fund', {
      accountId,
      amount: Number(amount).toFixed(2),
    });
    return normalizeAccountDto(response.data);
  },

  async getTransactions({ page = 0, size = 20 } = {}) {
    const response = await axiosClient.get('/admin/transactions', { params: { page, size } });
    return normalizePage(response.data, page, size, (tx) => ({
      transactionId: tx.transactionId ?? null,
      transactionReference: tx.transactionReference ?? null,
      senderAccountId: tx.senderAccountId ?? null,
      senderAccountNumber: tx.senderAccountNumber ?? null,
      receiverAccountId: tx.receiverAccountId ?? null,
      receiverAccountNumber: tx.receiverAccountNumber ?? null,
      amount: toNullableNumber(tx.amount),
      status: tx.status ?? null,
      createdAt: tx.createdAt ?? null,
      completedAt: tx.completedAt ?? null,
    }));
  },

  async getDevices({ page = 0, size = 20 } = {}) {
    const response = await axiosClient.get('/admin/devices', { params: { page, size } });
    return normalizePage(response.data, page, size, normalizeDeviceDto);
  },

  async revokeDevice(deviceIdentifier) {
    const response = await axiosClient.delete(
      `/admin/devices/${encodeURIComponent(deviceIdentifier)}`
    );
    return normalizeDeviceDto(response.data);
  },

  async getAuthorizations({ page = 0, size = 20 } = {}) {
    const response = await axiosClient.get('/admin/authorizations', { params: { page, size } });
    return normalizePage(response.data, page, size, normalizeAuthorizationDto);
  },

  async revokeAuthorization(authorizationId) {
    const response = await axiosClient.delete(
      `/admin/authorizations/${encodeURIComponent(authorizationId)}`
    );
    return normalizeAuthorizationDto(response.data);
  },
};
