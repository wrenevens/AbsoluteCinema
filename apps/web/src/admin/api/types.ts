export type EntityId = string;

export interface Branch {
  id: EntityId;
  name: string;
  address: string;
  city: string;
  phone: string;
  rooms: number;
  createdAt: string;
}

export interface Genre {
  id: EntityId;
  name: string;
  movieCount: number;
}

export interface Movie {
  id: EntityId;
  title: string;
  duration: number;
  director: string;
  cast: string;
  genreIds: string[];
  genres: string[];
  releaseDate: string;
  language: string;
  rating: string;
  image: string;
  description: string;
  trailer: string;
}

export interface Room {
  id: EntityId;
  branchId: EntityId;
  branch: string;
  name: string;
  width: number;
  height: number;
  seatMap: string;
}

export interface PricingRule {
  id: EntityId;
  name: string;
  branch: string;
  seatType: string;
  format: string;
  price: number;
}

export type QueryValue = string | number | boolean | undefined | null;
export interface ListQuery {
  [key: string]: QueryValue;
  page?: number;
  limit?: number;
  search?: string;
  branchId?: string;
}
export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}
export interface Paged<T> {
  items: T[];
  meta: PaginationMeta;
}
