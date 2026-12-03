import { createContext, useCallback, useContext, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '@/admin/lib/utils';

const ToastContext = createContext(null);

const VARIANTS = {
  success: {
    icon: CheckCircle2,
    className: 'text-success',
    border: 'border-l-success',
  },
  error: {
    icon: AlertCircle,
    className: 'text-error',
    border: 'border-l-error',
  },
  warning: {
    icon: AlertTriangle,
    className: 'text-warning',
    border: 'border-l-warning',
  },
  info: {
    icon: Info,
    className: 'text-primary-600',
    border: 'border-l-primary-600',
  },
};

function ToastViewport({ toasts, onDismiss }) {
  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-[calc(100%-32px)] max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => {
        const variant = VARIANTS[toast.variant] ?? VARIANTS.success;
        const Icon = variant.icon;

        return (
          <div
            key={toast.id}
            role="status"
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-xl border border-l-4 border-neutral-200 bg-white p-4 text-sm text-neutral-800 shadow-lg',
              variant.border,
            )}
          >
            <Icon
              size={18}
              className={cn('mt-0.5 shrink-0', variant.className)}
              aria-hidden="true"
            />
            <span className="flex-1 leading-5">{toast.message}</span>
            <button
              type="button"
              aria-label="Đóng thông báo"
              onClick={() => onDismiss(toast.id)}
              className="rounded-md p-0.5 text-neutral-400 transition-colors duration-150 hover:bg-neutral-100 hover:text-neutral-700"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback(
    (message, variant = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      setToasts((current) => [...current, { id, message, variant }]);
      window.setTimeout(() => dismiss(id), 3500);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ push, dismiss }}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast phải được dùng bên trong ToastProvider.');
  return context;
}
