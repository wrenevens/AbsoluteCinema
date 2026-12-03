import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiClient, type ApiResponse } from '../../services/apiClient';

interface Session {
  accessToken: string;
}

export interface Profile {
  email: string;
  fullName: string | null;
  phoneNumber: string | null;
}

async function readProfile(accessToken: string) {
  const response = await apiClient<ApiResponse<Profile>>('/auth/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return response.data;
}

export async function signIn(email: string, password: string) {
  const response = await apiClient<ApiResponse<Session>>('/auth/login', {
    credentials: 'include',
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  return readProfile(response.data.accessToken);
}

export function signOut() {
  return apiClient<void>('/auth/logout', { credentials: 'include', method: 'POST' });
}

export const profileQuery = queryOptions({
  queryKey: ['auth', 'profile'],
  staleTime: 60_000,
  retry: false,
  refetchOnWindowFocus: false,
  queryFn: async () => {
    try {
      const response = await apiClient<ApiResponse<Session>>('/auth/refresh', {
        credentials: 'include',
        method: 'POST',
      });
      return await readProfile(response.data.accessToken);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },
});

export function useSignOut() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: signOut,
    onSuccess: async () => {
      await client.cancelQueries({ queryKey: profileQuery.queryKey });
      client.setQueryData(profileQuery.queryKey, null);
    },
  });
}
