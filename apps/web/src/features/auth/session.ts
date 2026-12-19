import { queryOptions, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { customerAuthApi, type Session } from '../../customer/api/auth';
import { ApiError } from '../../services/apiClient';
import { loadChatHistory } from '../chat/history';

export type { Profile } from '../../customer/api/auth';

let session: { token: string; expiresAt: number; id: string | null } | undefined;
const listeners = new Set<() => void>();
const authChangeKey = 'absolute-cinema:auth-change';
let authVersion = 0;

export function getCustomerSessionId() {
  return session?.id ?? null;
}

export function subscribeToCustomerSession(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifySessionListeners() {
  for (const listener of listeners) listener();
}

function publishAuthChange(id: string | null) {
  try {
    localStorage.setItem(authChangeKey, JSON.stringify({ id, time: Date.now() }));
  } catch {
    // Other tabs will detect revoked sessions when they reconnect.
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== authChangeKey || !event.newValue) return;
    let id: unknown;
    try {
      id = JSON.parse(event.newValue)?.id;
    } catch {
      return;
    }
    if (id !== null && typeof id !== 'string') return;
    if (id && id === session?.id) return;
    authVersion += 1;
    session = undefined;
    guestUntil = id ? 0 : Date.now() + 30_000;
    loadChatHistory(id);
    notifySessionListeners();
    if (id && listeners.size > 0) {
      void Promise.resolve(refreshRequest)
        .catch(() => undefined)
        .then(() => accessToken())
        .catch(() => undefined);
    }
  });
}
let refreshRequest: Promise<string> | undefined;
let guestUntil = 0;

function rememberSession({ accessToken, expiresIn, sessionId }: Session) {
  const id = sessionId ?? null;
  const previous = getCustomerSessionId();
  session = { token: accessToken, expiresAt: Date.now() + expiresIn * 1_000, id };
  loadChatHistory(id);
  if (id !== previous) notifySessionListeners();
  guestUntil = 0;
  return accessToken;
}

async function withRefreshLock<T>(request: () => Promise<T>): Promise<T> {
  // The refresh cookie rotates. Tabs must use it one at a time.
  const locks = globalThis.navigator?.locks;
  return locks ? await locks.request('absolute-cinema:auth-refresh', request) : request();
}

function accessToken() {
  if (session && session.expiresAt - Date.now() > 5_000) return Promise.resolve(session.token);

  const version = authVersion;
  refreshRequest ??= withRefreshLock(async () => {
    if (version !== authVersion) throw new ApiError(401, 'UNAUTHORIZED');
    try {
      const result = await customerAuthApi.refresh();
      if (version !== authVersion) throw new ApiError(401, 'UNAUTHORIZED');
      return rememberSession(result);
    } catch (error) {
      if (version === authVersion && error instanceof ApiError && error.status === 401) {
        session = undefined;
        loadChatHistory(null);
        notifySessionListeners();
      }
      throw error;
    }
  }).finally(() => {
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
    if (session?.token === token) session.expiresAt = 0;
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
  const token = await withRefreshLock(async () => {
    const result = await customerAuthApi.login(email, password);
    authVersion += 1;
    const token = rememberSession(result);
    publishAuthChange(getCustomerSessionId());
    return token;
  });
  return customerAuthApi.getProfile(token);
}

async function signOut() {
  await refreshRequest?.catch(() => undefined);
  await withRefreshLock(() => customerAuthApi.logout());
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
  authVersion += 1;
  session = undefined;
  loadChatHistory(null);
  notifySessionListeners();
  publishAuthChange(null);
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
