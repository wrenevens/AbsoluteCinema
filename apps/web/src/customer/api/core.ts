import { apiClient, type ApiResponse, type Pagination } from '../../services/apiClient';

export type CorePage<T> = ApiResponse<T[], { pagination: Pagination }>;

export async function readCoreData<T>(path: string, init?: RequestInit): Promise<T> {
  return (await apiClient<ApiResponse<T>>(path, init)).data;
}

export async function readAllByName<T>(path: string, signal: AbortSignal): Promise<T[]> {
  const items: T[] = [];
  let page = 1;
  let totalPages: number;
  do {
    const response = await apiClient<CorePage<T>>(
      `${path}?page=${page}&limit=100&sortBy=name&sortOrder=asc`,
      { signal },
    );
    items.push(...response.data);
    totalPages = response.meta.pagination.totalPages;
    page += 1;
  } while (page <= totalPages);
  return items;
}
