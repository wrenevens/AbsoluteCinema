import { createContext, useContext, useState, useCallback, type PropsWithChildren } from 'react';
import { adminApi, hydrateAdminDataset } from './index';
import { clearAdminDataset } from './hydrate';
import { showtimes } from './dataset';
import type { Showtime } from './types';

const AdminDataContext = createContext({
  version: 0,
  reload: async () => {},
  clear: () => {},
  saveShowtime: (_showtime: Showtime) => {},
});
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
  const saveShowtime = useCallback((showtime: Showtime) => {
    const rows = showtimes as unknown as Showtime[];
    const index = rows.findIndex(({ id }) => id === showtime.id);
    if (index === -1) rows.push(showtime);
    else rows[index] = showtime;
    rows.sort((left, right) => right.start.localeCompare(left.start));
    setVersion((v) => v + 1);
  }, []);
  return (
    <AdminDataContext.Provider value={{ version, reload, clear, saveShowtime }}>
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
