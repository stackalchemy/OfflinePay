/**
 * Safe Service Worker registration for offline-first app shell caching.
 * Registers on production builds (or localhost when sw.js exists).
 */
export function registerServiceWorker({ onStatusChange } = {}) {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    onStatusChange?.('unsupported');
    return () => {};
  }

  // Only register on HTTPS or localhost (browser requirement)
  const isSecure =
    window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';

  if (!isSecure) {
    onStatusChange?.('insecure');
    return () => {};
  }

  // Avoid interfering with Vite HMR in dev unless explicitly wanted
  if (import.meta.env.DEV) {
    onStatusChange?.('dev-skipped');
    return () => {};
  }

  const onLoad = async () => {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      onStatusChange?.(registration.active ? 'active' : 'installed');

      registration.addEventListener('updatefound', () => {
        const newWorker = registration.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            onStatusChange?.('update-available');
          } else if (newWorker.state === 'activated') {
            onStatusChange?.('active');
          }
        });
      });
    } catch (err) {
      console.warn('[OfflinePay] Service worker registration failed:', err);
      onStatusChange?.('error');
    }
  };

  if (document.readyState === 'complete') {
    onLoad();
  } else {
    window.addEventListener('load', onLoad, { once: true });
  }

  return () => {
    window.removeEventListener('load', onLoad);
  };
}
