import { withAccessToken } from '@/features/auth/session';
import { apiClient, ApiError, apiPage, type ApiResponse } from '@/services/apiClient';
import type { ListQuery, Paged } from './types';

export class AdminApiError extends ApiError {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(status, code);
    this.message = message;
    this.name = 'AdminApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function buildQuery(query?: ListQuery): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}

function authenticatedRequest<T>(
  send: (init: RequestInit) => Promise<T>,
  init?: RequestInit,
): Promise<T> {
  return withAccessToken(async (token) => {
    const headers = new Headers(init?.headers);
    headers.set('Authorization', `Bearer ${token}`);
    try {
      return await send({ ...init, headers });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      const message =
        error.code === 'INVALID_API_RESPONSE'
          ? 'Phản hồi từ API không đúng định dạng.'
          : (error.serverMessage ?? error.message);
      throw new AdminApiError(error.status, error.code ?? 'REQUEST_FAILED', message, error.details);
    }
  });
}

/** Unwraps the Core `{ success, data, meta }` envelope. */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const body = await authenticatedRequest(
    (options) => apiClient<ApiResponse<T> | undefined>(path, options),
    init,
  );
  return body?.data as T;
}

/** Unwraps a paginated Core response. */
export async function requestPage<T>(
  path: string,
  query?: ListQuery,
  signal?: AbortSignal,
): Promise<Paged<T>> {
  const response = await authenticatedRequest(
    (options) => apiPage<T>(`${path}${buildQuery(query)}`, options),
    { signal },
  );
  return { items: response.data, meta: response.meta.pagination };
}

/** Fetches every page of a collection (for hydration into the local cache). */
export async function requestAll<T>(
  path: string,
  query?: Omit<ListQuery, 'page' | 'limit'>,
  signal?: AbortSignal,
): Promise<T[]> {
  const first = await requestPage<T>(path, { ...query, page: 1, limit: 100 }, signal);
  if (first.meta.totalPages <= 1) return first.items;

  const rest: T[] = [];
  for (let page = 2; page <= first.meta.totalPages; page += 1) {
    const next = await requestPage<T>(path, { ...query, page, limit: 100 }, signal);
    rest.push(...next.items);
  }
  return [...first.items, ...rest];
}
