import { queryOptions, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { customerAuthApi, type Session } from '../../customer/api/auth';
import { ApiError } from '../../services/apiClient';

export type { Profile } from '../../customer/api/auth';

let session: { token: string; expiresAt: number } | undefined;
let refreshRequest: Promise<string> | undefined;
let guestUntil = 0;

function rememberSession({ accessToken, expiresIn }: Session) {
  session = { token: accessToken, expiresAt: Date.now() + expiresIn * 1_000 };
  guestUntil = 0;
  return accessToken;
}

async function refreshSession() {
  const refresh = () => customerAuthApi.refresh();
  // The refresh cookie rotates. Tabs must use it one at a time.
  return globalThis.navigator?.locks?.request('absolute-cinema:auth-refresh', refresh) ?? refresh();
}

function accessToken() {
  if (session && session.expiresAt - Date.now() > 5_000) return Promise.resolve(session.token);

  refreshRequest ??= refreshSession()
    .then(rememberSession)
    .finally(() => {
      refreshRequest = undefined;
    });
  return refreshRequest;
}

export async function withAccessToken<T>(request: (token: string) => Promise<T>): Promise<T> {
  const token = await accessToken();
  try {
    return await request(token);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    if (session?.token === token) session = undefined;
    return request(await accessToken());
  }
}

export async function withOptionalAccessToken<T>(request: (token?: string) => Promise<T>) {
  if (!session && Date.now() < guestUntil) return request();
  const token = await accessToken().catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) {
      guestUntil = Date.now() + 30_000;
      return undefined;
    }
    throw error;
  });
  return token ? withAccessToken(request) : request();
}

export async function signIn(email: string, password: string) {
  await refreshRequest?.catch(() => undefined);
  const token = rememberSession(await customerAuthApi.login(email, password));
  return customerAuthApi.getProfile(token);
}

async function signOut() {
  await refreshRequest?.catch(() => undefined);
  await customerAuthApi.logout();
}

export const profileQuery = queryOptions({
  queryKey: ['auth', 'profile'],
  staleTime: 60_000,
  retry: false,
  refetchOnWindowFocus: false,
  queryFn: async () => {
    try {
      return await withOptionalAccessToken((token) =>
        token ? customerAuthApi.getProfile(token) : Promise.resolve(null),
      );
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },
});

export async function clearCustomerSession(client: QueryClient) {
  session = undefined;
  guestUntil = Date.now() + 30_000;
  await client.cancelQueries({ queryKey: ['showtimes', 'seats'] });
  client.removeQueries({ queryKey: ['showtimes', 'seats'] });
  await client.cancelQueries({ queryKey: ['customer-bookings'] });
  client.removeQueries({ queryKey: ['customer-bookings'] });
  await client.cancelQueries({ queryKey: profileQuery.queryKey });
  client.setQueryData(profileQuery.queryKey, null);
}

export async function resetCustomerPassword(token: string, newPassword: string) {
  await refreshRequest?.catch(() => undefined);
  await customerAuthApi.resetPassword(token, newPassword);
}

export function changeCustomerPassword(currentPassword: string, newPassword: string) {
  return withAccessToken((token) =>
    customerAuthApi.changePassword(token, currentPassword, newPassword),
  );
}

export function useSignOut() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: signOut,
    onSuccess: () => clearCustomerSession(client),
  });
}
