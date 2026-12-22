const API_BASE_URL = (import.meta.env.VITE_CORE_API_URL || 'http://localhost:3000/api/v1').replace(
  /\/+$/,
  '',
);

export function coreWebSocketUrl(path: string) {
  const base = (import.meta.env.VITE_CORE_WS_URL || API_BASE_URL).replace(/\/+$/, '');
  const url = new URL(base + path, window.location.href);
  url.protocol = ['https:', 'wss:'].includes(url.protocol) ? 'wss:' : 'ws:';
  return url.toString();
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code?: string,
    readonly serverMessage?: string,
    readonly details?: unknown,
    readonly requestId?: string,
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

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export type ApiPage<T> = ApiResponse<T[], { pagination: Pagination }>;

function isPagination(value: unknown): value is Pagination {
  return (
    isObject(value) &&
    [value.page, value.limit].every(
      (n) => typeof n === 'number' && Number.isSafeInteger(n) && n > 0,
    ) &&
    [value.totalItems, value.totalPages].every(
      (n) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0,
    )
  );
}

async function request(path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  headers.set('Accept', 'application/json');
  if (typeof init?.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(`${API_BASE_URL}${path}`, { ...init, headers });
}

async function readEnvelope(response: Response): Promise<ApiResponse<unknown, unknown>> {
  const body: unknown = await response.json().catch((error: unknown) => {
    if (error instanceof SyntaxError) return null;
    throw error;
  });
  if (!response.ok) {
    if (
      isObject(body) &&
      body.success === false &&
      isObject(body.error) &&
      typeof body.error.code === 'string' &&
      typeof body.error.message === 'string' &&
      Object.hasOwn(body.error, 'details') &&
      isObject(body.meta) &&
      (body.meta.requestId === null || typeof body.meta.requestId === 'string')
    ) {
      throw new ApiError(
        response.status,
        body.error.code,
        body.error.message,
        body.error.details,
        body.meta.requestId ?? undefined,
      );
    }
    throw new ApiError(response.status, 'INVALID_API_RESPONSE');
  }

  if (
    isObject(body) &&
    body.success === true &&
    Object.hasOwn(body, 'data') &&
    (body.meta === null || isObject(body.meta))
  ) {
    return { success: true, data: body.data, meta: body.meta };
  }
  throw new ApiError(response.status, 'INVALID_API_RESPONSE');
}

export async function apiClient<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await request(path, init);
  if (response.status === 204) return undefined as T;
  return (await readEnvelope(response)) as T;
}

export async function apiPage<T>(path: string, init?: RequestInit): Promise<ApiPage<T>> {
  const response = await request(path, init);
  const { data, meta } = await readEnvelope(response);
  if (!Array.isArray(data) || !isObject(meta) || !isPagination(meta.pagination)) {
    throw new ApiError(response.status, 'INVALID_API_RESPONSE');
  }
  return { success: true, data, meta: { pagination: meta.pagination } };
}
