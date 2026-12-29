import { axiosClient } from './axiosClient';

/**
 * Offline Authorization API — Confirmed Spring Boot Endpoints
 *
 * Base path: /offline-authorizations (under VITE_API_BASE_URL)
 * - GET    /offline-authorizations                    -> List<OfflineAuthorizationResponseDTO> (200)
 * - POST   /offline-authorizations                    -> { amount, expiresAt, deviceIdentifier } -> DTO (201)
 * - DELETE /offline-authorizations/{authorizationId}  -> OfflineAuthorizationResponseDTO (200)
 */
export const AUTHORIZATION_API_STATUS = {
  confirmed: true,
  note: 'Integrated with /api/v1/offline-authorizations endpoints.',
};

function toFiniteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

/**
 * Formats a Date into a UTC Java LocalDateTime string: YYYY-MM-DDTHH:mm:ss (no trailing Z).
 * Matches backend UTC LocalDateTime expiry checks across all services.
 */
export function toLocalDateTimeString(dateInput) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid expiry date.');
  }
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`
  );
}

function normalizeAuthorizationDto(data) {
  if (!data || typeof data !== 'object') return null;
  return {
    authorizationId: data.authorizationId ?? null,
    deviceIdentifier: data.deviceIdentifier ?? null,
    authorizedAmount: toFiniteNumber(data.authorizedAmount),
    remainingAmount: toFiniteNumber(data.remainingAmount),
    status: data.status ?? null,
    createdAt: data.createdAt ?? null,
    expiresAt: data.expiresAt ?? null,
  };
}

export const authorizationApi = {
  async listAuthorizations() {
    const response = await axiosClient.get('/offline-authorizations');
    const items = Array.isArray(response.data) ? response.data : [];
    return items.map(normalizeAuthorizationDto).filter(Boolean);
  },

  async createAuthorization({ amount, expiresAt, deviceIdentifier }) {
    const formattedExpiry =
      typeof expiresAt === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(expiresAt)
        ? expiresAt
        : toLocalDateTimeString(expiresAt);

    const response = await axiosClient.post('/offline-authorizations', {
      amount: Number(amount).toFixed(2),
      expiresAt: formattedExpiry,
      deviceIdentifier: String(deviceIdentifier).trim(),
    });
    return normalizeAuthorizationDto(response.data);
  },

  async revokeAuthorization(authorizationId) {
    const response = await axiosClient.delete(
      `/offline-authorizations/${encodeURIComponent(authorizationId)}`
    );
    return normalizeAuthorizationDto(response.data);
  },
};
