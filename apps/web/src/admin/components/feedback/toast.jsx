import { createContext, useCallback, useContext } from 'react';
import { toast } from 'sonner';
import { Toaster } from '@/components/ui/sonner';

const ToastContext = createContext(null);

/** Project-specific toast API backed by the shadcn/ui Sonner primitive. */
export function ToastProvider({ children }) {
  const dismiss = useCallback((id) => toast.dismiss(id), []);

  const push = useCallback((message, variant = 'success') => {
    const method = typeof toast[variant] === 'function' ? variant : 'success';
    return toast[method](message);
  }, []);

  return (
    <ToastContext.Provider value={{ push, dismiss }}>
      {children}
      <Toaster position="bottom-right" richColors closeButton />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast phải được dùng bên trong ToastProvider.');
  return context;
}
