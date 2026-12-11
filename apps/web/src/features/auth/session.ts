import { queryOptions, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { customerAuthApi, type Session } from '../../customer/api/auth';
import { ApiError } from '../../services/apiClient';

export type { Profile } from '../../customer/api/auth';

let session: { token: string; expiresAt: number } | undefined;
let refreshRequest: Promise<string> | undefined;

function rememberSession({ accessToken, expiresIn }: Session) {
  session = { token: accessToken, expiresAt: Date.now() + expiresIn * 1_000 };
  return accessToken;
}

function accessToken() {
  if (session && session.expiresAt - Date.now() > 5_000) return Promise.resolve(session.token);

  refreshRequest ??= customerAuthApi
    .refresh()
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

export async function bookingAccessToken(): Promise<string | undefined> {
  try {
    return await accessToken();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return undefined;
    throw error;
  }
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
      return await withAccessToken(customerAuthApi.getProfile);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },
});

export async function clearCustomerSession(client: QueryClient) {
  session = undefined;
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
