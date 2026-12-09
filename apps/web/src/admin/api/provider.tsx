import {
  createContext,
  useContext,
  useState,
  useCallback,
  useRef,
  type PropsWithChildren,
} from 'react';
import { adminApi } from './index';
import { clearAdminDataset, loadAdminDataset } from './hydrate';

const AdminDataContext = createContext({
  version: 0,
  reload: async (_branchId?: string | null) => {},
  clear: () => {},
});

export function AdminDataProvider({ children }: PropsWithChildren) {
  const [version, setVersion] = useState(0);
  const branchId = useRef<string | null>(null);
  const generation = useRef(0);
  const reload = useCallback(async (scope?: string | null) => {
    if (scope !== undefined) branchId.current = scope;
    const current = ++generation.current;
    const apply = await loadAdminDataset(adminApi, branchId.current);
    if (current !== generation.current) return;
    apply();
    setVersion((value) => value + 1);
  }, []);
  const clear = useCallback(() => {
    generation.current++;
    branchId.current = null;
    clearAdminDataset();
    setVersion((value) => value + 1);
  }, []);
  return (
    <AdminDataContext.Provider value={{ version, reload, clear }}>
      {children}
    </AdminDataContext.Provider>
  );
}

export function useAdminData() {
  return useContext(AdminDataContext);
}
