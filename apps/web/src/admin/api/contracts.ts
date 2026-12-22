import type { SeatType } from '@/features/booking/venues';
import type { Branch, Genre, ListQuery, Movie, Paged, PricingRule, Room } from './types';

export interface ReadResource<T> {
  list(query?: ListQuery, signal?: AbortSignal): Promise<Paged<T>>;
  get(id: string, signal?: AbortSignal): Promise<T | null>;
}

export interface CrudResource<
  T,
  CreateInput = Partial<T>,
  UpdateInput = Partial<T>,
> extends ReadResource<T> {
  create(input: CreateInput): Promise<T>;
  update(id: string, input: UpdateInput): Promise<T>;
  remove(id: string): Promise<void>;
}

export type MovieWriteInput = Partial<Movie> & { posterFile?: File };

export interface AdminApi {
  branches: CrudResource<Branch>;
  genres: CrudResource<Genre>;
  movies: CrudResource<Movie, MovieWriteInput, MovieWriteInput>;
  rooms: CrudResource<
    Room,
    Partial<Room> & { seats?: { rowNo: number; colNo: number; type: SeatType }[] }
  >;
  pricingRules: Pick<CrudResource<PricingRule>, 'list' | 'get' | 'update'>;
}
