import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/authApi';
import {
  clearAuthStorage,
  getAccessToken,
  getStoredSessionUser,
  onUnauthorized,
  setAccessToken,
  setStoredSessionUser,
} from '../api/axiosClient';
import { DEMO_USER } from '../services/offline/demoStore';

const AuthContext = createContext(null);

/**
 * Parses non-sensitive claims from a standard JWT payload (UI display only).
 * Security enforcement always resides on the Spring Boot backend.
 */
function parseJwtClaims(token) {
  if (!token || token.startsWith('demo-token-')) return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      window
        .atob(base64)
        .split('')
        .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
        .join('')
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredSessionUser());
  const [token, setToken] = useState(() => getAccessToken());
  const [isLoading, setIsLoading] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);

  const isDemoMode = Boolean(user?.isDemo || token?.startsWith('demo-token-'));
  const isAuthenticated = Boolean(user && token);

  const logout = useCallback((options = {}) => {
    clearAuthStorage();
    setUser(null);
    setToken(null);
    setSessionExpired(Boolean(options.expired));
  }, []);

  // Listen for 401 unauthorized events from axiosClient
  useEffect(() => {
    return onUnauthorized(() => {
      if (isAuthenticated && !isDemoMode) {
        logout({ expired: true });
      }
    });
  }, [isAuthenticated, isDemoMode, logout]);

  // Periodically check JWT `exp` claim for real backend sessions
  useEffect(() => {
    if (!token || isDemoMode) return undefined;
    const claims = parseJwtClaims(token);
    if (!claims?.exp) return undefined;

    const expiryMs = claims.exp * 1000;
    const remaining = expiryMs - Date.now();
    if (remaining <= 0) {
      logout({ expired: true });
      return undefined;
    }

    const timer = setTimeout(() => {
      logout({ expired: true });
    }, Math.min(remaining, 2147483647));

    return () => clearTimeout(timer);
  }, [token, isDemoMode, logout]);

  const login = useCallback(async ({ email, password, rememberMe = true }) => {
    setIsLoading(true);
    setSessionExpired(false);
    try {
      const response = await authApi.login({ email, password });
      const accessToken = response.accessToken;
      const claims = parseJwtClaims(accessToken);

      const rawRoles =
        claims?.authorities ??
        claims?.roles ??
        claims?.role ??
        response.roles ??
        response.role ??
        'USER';

      const roleList = Array.isArray(rawRoles) ? rawRoles : [rawRoles];

      const normalizedRole = roleList.some((r) => {
        const value = String(r).toUpperCase();
        return value === 'ROLE_ADMIN' || value === 'ADMIN';
      })
        ? 'ADMIN'
        : 'USER';

      const profile = {
        id: response.userId || response.id || claims?.userId || claims?.sub || 'BACKEND-USER',
        fullName: response.fullName || response.name || email.split('@')[0],
        email: response.email || claims?.sub || email.trim(),
        phoneNumber: response.phoneNumber || null,
        accountNumber: response.accountNumber || null,
        role: normalizedRole,
        status: response.status || 'ACTIVE',
        isDemo: false,
      };

      setAccessToken(accessToken, rememberMe);
      setStoredSessionUser(profile, rememberMe);
      setToken(accessToken);
      setUser(profile);
      return { user: profile, source: 'BACKEND' };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const enterDemoMode = useCallback((role = 'USER') => {
    setSessionExpired(false);
    const demoToken = `demo-token-${Date.now()}`;
    const demoProfile = {
      ...DEMO_USER,
      role: role === 'ADMIN' ? 'ADMIN' : 'USER',
      isDemo: true,
    };
    setAccessToken(demoToken, true);
    setStoredSessionUser(demoProfile, true);
    setToken(demoToken);
    setUser(demoProfile);
    return { user: demoProfile, source: 'DEMO' };
  }, []);

  const switchDemoRole = useCallback(
    (nextRole) => {
      if (!isDemoMode || !user) return;
      const updated = { ...user, role: nextRole === 'ADMIN' ? 'ADMIN' : 'USER' };
      setStoredSessionUser(updated, true);
      setUser(updated);
    },
    [isDemoMode, user]
  );

  const register = useCallback(async (payload) => {
    setIsLoading(true);
    try {
      const created = await authApi.register(payload);
      return { user: created, source: 'BACKEND' };
    } finally {
      setIsLoading(false);
    }
  }, []);

  const clearExpiredBanner = useCallback(() => {
    setSessionExpired(false);
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated,
      isDemoMode,
      isAdmin: user?.role === 'ADMIN',
      isLoading,
      sessionExpired,
      login,
      register,
      enterDemoMode,
      switchDemoRole,
      logout,
      clearExpiredBanner,
    }),
    [
      user,
      token,
      isAuthenticated,
      isDemoMode,
      isLoading,
      sessionExpired,
      login,
      register,
      enterDemoMode,
      switchDemoRole,
      logout,
      clearExpiredBanner,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
