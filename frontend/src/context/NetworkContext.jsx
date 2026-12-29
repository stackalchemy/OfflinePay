import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { registerServiceWorker } from '../services/offline/swRegister';

const NetworkContext = createContext(null);

export function NetworkProvider({ children }) {
  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [swStatus, setSwStatus] = useState('checking');

  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const cleanupSw = registerServiceWorker({ onStatusChange: setSwStatus });

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      cleanupSw();
    };
  }, []);

  const isOnline = browserOnline && !simulatedOffline;

  const toggleSimulatedOffline = useCallback(() => {
    setSimulatedOffline((prev) => !prev);
  }, []);

  const value = useMemo(
    () => ({
      browserOnline,
      simulatedOffline,
      isOnline,
      swStatus,
      toggleSimulatedOffline,
      setSimulatedOffline,
    }),
    [browserOnline, simulatedOffline, isOnline, swStatus, toggleSimulatedOffline]
  );

  return <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>;
}

export function useNetwork() {
  const ctx = useContext(NetworkContext);
  if (!ctx) throw new Error('useNetwork must be used inside NetworkProvider');
  return ctx;
}
