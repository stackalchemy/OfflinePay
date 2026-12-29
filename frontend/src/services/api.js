import axios from 'axios';

const useDevProxy = import.meta.env.VITE_USE_DEV_PROXY === 'true';
export const API_BASE_URL = useDevProxy
  ? ''
  : import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080';

const TOKEN_KEY = 'offlinepay_auth_token';

export function getStoredToken() {
  return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || null;
}

export function setStoredToken(token, rememberMe = false) {
  sessionStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(TOKEN_KEY);
  if (!token) return;
  if (rememberMe) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    sessionStorage.setItem(TOKEN_KEY, token);
  }
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 12000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/**
 * Normalizes Spring Boot GlobalExceptionHandler payloads, HTTP statuses,
 * and network/CORS failures into a consistent error object.
 */
export function normalizeApiError(error) {
  if (!error) {
    return { status: 0, message: 'An unexpected error occurred.', fieldErrors: {}, isNetworkOrCors: false };
  }

  if (error.response) {
    const { status, data } = error.response;

    // 400 ValidationExceptionResponseDTO from com.OfflinPay.Exception.GlobalExceptionHandler
    if (status === 400 && data && typeof data === 'object') {
      const fieldErrors = data.fieldErrors || data.FieldErrors || {};
      return {
        status,
        message: data.message || 'Validation failed. Check the highlighted fields.',
        fieldErrors,
        isNetworkOrCors: false,
      };
    }

    // 409 ExceptionforDuplicate from com.OfflinPay.Exception.GlobalExceptionHandler
    if (status === 409 && data && typeof data === 'object') {
      return {
        status,
        message: data.message || 'A user with this email or phone number already exists.',
        fieldErrors: {},
        isNetworkOrCors: false,
      };
    }

    if (status === 401 || status === 403) {
      return {
        status,
        message: 'Authentication required or session expired.',
        fieldErrors: {},
        isNetworkOrCors: false,
      };
    }

    const fallbackMsg =
      typeof data === 'string'
        ? data.trim()
        : data?.message || `Request failed with status ${status}.`;

    return {
      status,
      message: fallbackMsg,
      fieldErrors: {},
      isNetworkOrCors: false,
    };
  }

  // No HTTP response -> offline, backend down, or CORS blocked
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  return {
    status: 0,
    message: isOffline
      ? 'You are currently offline. Cannot reach the Spring Boot backend.'
      : `Unable to reach backend at ${API_BASE_URL || 'localhost:8080'}. Verify Spring Boot is running and CORS is enabled (or enable Vite proxy / Demo mode).`,
    fieldErrors: {},
    isNetworkOrCors: true,
  };
}
