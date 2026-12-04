import { createContext, useContext, useState, useCallback, type PropsWithChildren } from 'react';
import { adminApi, hydrateAdminDataset } from './index';
import { clearAdminDataset } from './hydrate';

const AdminDataContext = createContext({ version: 0, reload: async () => {}, clear: () => {} });
export function AdminDataProvider({ children }: PropsWithChildren) {
  const [version, setVersion] = useState(0);
  const reload = useCallback(async () => {
    if (adminApi.source !== 'http') return;
    await hydrateAdminDataset(adminApi);
    setVersion((v) => v + 1);
  }, []);
  const clear = useCallback(() => {
    clearAdminDataset();
    setVersion((v) => v + 1);
  }, []);
  return (
    <AdminDataContext.Provider value={{ version, reload, clear }}>
      {children}
    </AdminDataContext.Provider>
  );
}
export function useAdminDataVersion() {
  return useContext(AdminDataContext).version;
}
export function useAdminData() {
  return useContext(AdminDataContext);
}
