import type { ListQuery, Paged, PaginationMeta } from './types';

const API_BASE_URL = import.meta.env.VITE_CORE_API_URL ?? 'http://localhost:3000/api/v1';

/** Storage key the real auth flow will use once login is wired. */
const ACCESS_TOKEN_KEY = 'abscinema.accessToken';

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

export class AdminApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function authHeaders(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const token = window.localStorage.getItem(ACCESS_TOKEN_KEY);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function buildQuery(query?: ListQuery): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}

async function requestResponse(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...authHeaders(),
      ...init?.headers,
    },
  });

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
export async function requestPage<T>(path: string, query?: ListQuery): Promise<Paged<T>> {
  const response = await requestResponse(`${path}${buildQuery(query)}`);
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
  pageSize = 100,
): Promise<T[]> {
  const first = await requestPage<T>(path, { ...query, page: 1, limit: pageSize });
  if (first.meta.totalPages <= 1) return first.items;

  const rest: T[] = [];
  for (let page = 2; page <= first.meta.totalPages; page += 1) {
    const next = await requestPage<T>(path, { ...query, page, limit: pageSize });
    rest.push(...next.items);
  }
  return [...first.items, ...rest];
}
