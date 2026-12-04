import type { PropsWithChildren } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/admin/app/auth-context';
import { AdminDataProvider } from '@/admin/api/provider';
import { ToastProvider } from '@/admin/components/feedback/toast';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <AdminDataProvider>{children}</AdminDataProvider>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
