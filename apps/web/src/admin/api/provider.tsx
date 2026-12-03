import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { adminApi, hydrateAdminDataset } from './index';

/**
 * Bumped after the HTTP adapter hydrates the local dataset. AdminLayout
 * consumes it so route pages re-render with the hydrated data.
 */
const AdminDataVersionContext = createContext(0);

export function AdminDataProvider({ children }: PropsWithChildren) {
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (adminApi.source !== 'http') return;
    let active = true;

    hydrateAdminDataset(adminApi)
      .then((domains) => {
        if (!active || domains.length === 0) return;
        console.info('[admin] hydrated from Core:', domains.join(', '));
        setVersion((current) => current + 1);
      })
      .catch((error) => {
        console.warn('[admin] Core hydration failed, staying on mock data.', error);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <AdminDataVersionContext.Provider value={version}>{children}</AdminDataVersionContext.Provider>
  );
}

export function useAdminDataVersion(): number {
  return useContext(AdminDataVersionContext);
}
