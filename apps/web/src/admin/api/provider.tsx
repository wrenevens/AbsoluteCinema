import {
  createContext,
  useContext,
  useRef,
  useState,
  useCallback,
  type PropsWithChildren,
} from 'react';
import { adminApi, hydrateAdminDataset } from './index';
import { clearAdminDataset } from './hydrate';
import { showtimes } from './dataset';
import type { Showtime } from './types';

const AdminDataContext = createContext({
  version: 0,
  reload: async (_cinemaId?: string) => {},
  clear: () => {},
  saveShowtime: (_showtime: Showtime) => {},
});
export function AdminDataProvider({ children }: PropsWithChildren) {
  const [version, setVersion] = useState(0);
  const scope = useRef<string | undefined>(undefined);
  const revision = useRef(0);
  const reload = useCallback(async (cinemaId = scope.current) => {
    if (adminApi.source !== 'http') return;
    scope.current = cinemaId;
    const next = ++revision.current;
    const active = () => revision.current === next;
    await hydrateAdminDataset(adminApi, cinemaId, active);
    if (active()) setVersion((v) => v + 1);
  }, []);
  const clear = useCallback(() => {
    revision.current++;
    scope.current = undefined;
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
