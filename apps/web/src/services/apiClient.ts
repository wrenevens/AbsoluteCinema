const API_BASE_URL = (import.meta.env.VITE_CORE_API_URL || 'http://localhost:3000/api/v1').replace(
  /\/+$/,
  '',
);

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code?: string,
  ) {
    super(`API request failed with status ${status}`);
  }
}

export function isResourceNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404 && error.code === 'RESOURCE_NOT_FOUND';
}

export interface ApiResponse<T, Meta = null> {
  success: true;
  data: T;
  meta: Meta;
}

export interface Pagination {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}

export function mediaUrl(value: string | null): string | null {
  if (!value?.trim()) return null;
  try {
    const apiOrigin = new URL(API_BASE_URL, window.location.origin).origin;
    const url = new URL(value, apiOrigin);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

export async function apiClient<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set('Accept', 'application/json');
  if (typeof init?.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: { code?: string } } | null;
    throw new ApiError(response.status, body?.error?.code);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
