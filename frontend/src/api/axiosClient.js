import axios from 'axios';
import { generateIdempotencyKey } from '../services/crypto/deviceCrypto';

const useDevProxy = import.meta.env.VITE_USE_DEV_PROXY === 'true';

/**
 * Base URL configured via Vite env variable.
 * Default matches existing OfflinePay backend convention: http://localhost:8080/api/v1
 */
export const API_BASE_URL = useDevProxy
  ? '/api/v1'
  : (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api/v1').replace(/\/+$/, '');

const TOKEN_KEY = 'accessToken';
const SESSION_USER_KEY = 'offlinepay_user_session';

// Listeners notified when the backend responds with HTTP 401 (expired/invalid JWT)
const unauthorizedListeners = new Set();

export function onUnauthorized(listener) {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

export function getAccessToken() {
  return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || null;
}

export function setAccessToken(token, rememberMe = true) {
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  if (!token) return;
  if (rememberMe) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    sessionStorage.setItem(TOKEN_KEY, token);
  }
}

export function getStoredSessionUser() {
  try {
    const raw = localStorage.getItem(SESSION_USER_KEY) || sessionStorage.getItem(SESSION_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredSessionUser(user, rememberMe = true) {
  localStorage.removeItem(SESSION_USER_KEY);
  sessionStorage.removeItem(SESSION_USER_KEY);
  if (!user) return;
  const serialized = JSON.stringify(user);
  if (rememberMe) {
    localStorage.setItem(SESSION_USER_KEY, serialized);
  } else {
    sessionStorage.setItem(SESSION_USER_KEY, serialized);
  }
}

export function clearAuthStorage() {
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(SESSION_USER_KEY);
  sessionStorage.removeItem(SESSION_USER_KEY);
}

/**
 * Helper to safely create headers with Idempotency-Key for mutating financial requests.
 */
export function withIdempotencyKey(key = generateIdempotencyKey(), extraHeaders = {}) {
  return {
    headers: {
      'Idempotency-Key': key,
      ...extraHeaders,
    },
  };
}

export const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

axiosClient.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token && !token.startsWith('demo-token-')) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

axiosClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401) {
      const url = error?.config?.url || '';
      const isAuthEndpoint = url.includes('/auth/login') || url.includes('/users');
      if (!isAuthEndpoint) {
        unauthorizedListeners.forEach((listener) => {
          try {
            listener(error);
          } catch {
            // Safe callback isolation
          }
        });
      }
    }
    return Promise.reject(normalizeApiError(error));
  }
);

export function normalizeApiError(error) {
  if (!error) {
    return {
      status: 0,
      message: 'An unexpected error occurred.',
      fieldErrors: {},
      isNetworkError: false,
      isUnauthorized: false,
    };
  }

  // Already normalized
  if (typeof error === 'object' && 'isNetworkError' in error && 'fieldErrors' in error) {
    return error;
  }

  if (error.response) {
    const { status, data } = error.response;

    if (status === 400 && data && typeof data === 'object') {
      const fieldErrors = data.fieldErrors || data.FieldErrors || {};
      return {
        status,
        message: data.message || 'Validation failed. Please review the highlighted fields.',
        fieldErrors,
        isNetworkError: false,
        isUnauthorized: false,
      };
    }

    if (status === 401) {
      return {
        status,
        message:
          (typeof data === 'object' && data?.message) ||
          'Invalid credentials or session expired. Please sign in again.',
        fieldErrors: {},
        isNetworkError: false,
        isUnauthorized: true,
      };
    }

    if (status === 403) {
      return {
        status,
        message:
          (typeof data === 'object' && data?.message) ||
          'You do not have permission to perform this action.',
        fieldErrors: {},
        isNetworkError: false,
        isUnauthorized: false,
      };
    }

    if (status === 409 && data && typeof data === 'object') {
      return {
        status,
        message: data.message || 'A resource with these details already exists.',
        fieldErrors: {},
        isNetworkError: false,
        isUnauthorized: false,
      };
    }

    const msg =
      typeof data === 'string' && data.trim()
        ? data.trim()
        : data?.message || `Request failed with HTTP ${status}.`;

    return {
      status,
      message: msg,
      fieldErrors: {},
      isNetworkError: false,
      isUnauthorized: false,
    };
  }

  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  return {
    status: 0,
    message: isOffline
      ? 'You are offline. Unable to reach the OfflinePay backend.'
      : `Unable to reach backend at ${API_BASE_URL}. Confirm the Spring Boot server is running and CORS is enabled.`,
    fieldErrors: {},
    isNetworkError: true,
    isUnauthorized: false,
  };
}
