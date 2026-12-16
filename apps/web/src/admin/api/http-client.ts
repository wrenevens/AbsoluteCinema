import { withAccessToken } from '@/features/auth/session';
import { ApiError } from '@/services/apiClient';
import type { ListQuery, Paged, PaginationMeta } from './types';

const API_BASE_URL = (import.meta.env.VITE_CORE_API_URL || 'http://localhost:3000/api/v1').replace(
  /\/+$/,
  '',
);

interface ErrorBody {
  code?: string;
  message?: string;
  details?: unknown;
}

interface Envelope<T> {
  success: boolean;
  data: T;
  meta?: { pagination?: PaginationMeta } | null;
  error?: ErrorBody;
}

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

function requestResponse(path: string, init?: RequestInit): Promise<Response> {
  return withAccessToken((token) => send(path, token, init));
}

async function send(path: string, token: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set('Accept', 'application/json');
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init?.body === 'string') headers.set('Content-Type', 'application/json');
  const response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  if (!response.ok) {
    let body: Envelope<unknown> | null;
    try {
      body = (await response.json()) as Envelope<unknown>;
    } catch {
      body = null;
    }
    throw new AdminApiError(
      response.status,
      body?.error?.code ?? 'REQUEST_FAILED',
      body?.error?.message ?? `Request failed with status ${response.status}.`,
      body?.error?.details,
    );
  }

  return response;
}

/** Unwraps the Core `{ success, data, meta }` envelope. */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await requestResponse(path, init);
  if (response.status === 204) return undefined as T;
  const body = (await response.json()) as Envelope<T>;
  return body.data;
}

/** Unwraps a paginated Core response. */
export async function requestPage<T>(
  path: string,
  query?: ListQuery,
  signal?: AbortSignal,
): Promise<Paged<T>> {
  const response = await requestResponse(`${path}${buildQuery(query)}`, { signal });
  const body = (await response.json()) as Envelope<T[]>;
  const pagination = body.meta?.pagination;
  const limit = pagination?.limit ?? query?.limit ?? 20;
  const items = body.data ?? [];
  return {
    items,
    meta: {
      page: pagination?.page ?? query?.page ?? 1,
      limit,
      totalItems: pagination?.totalItems ?? items.length,
      totalPages: pagination?.totalPages ?? (items.length > 0 ? 1 : 0),
    },
  };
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
