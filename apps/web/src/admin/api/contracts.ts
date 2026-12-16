import type { Branch, Genre, ListQuery, Movie, Paged, PricingRule, Room } from './types';

export interface ReadResource<T> {
  list(query?: ListQuery, signal?: AbortSignal): Promise<Paged<T>>;
  get(id: string, signal?: AbortSignal): Promise<T | null>;
}

export interface CrudResource<T, Input = Partial<T>> extends ReadResource<T> {
  create(input: Input): Promise<T>;
  update(id: string, input: Input): Promise<T>;
  remove(id: string): Promise<void>;
}

export type MovieWriteInput = Partial<Movie> & { posterFile?: File };

export interface AdminApi {
  branches: CrudResource<Branch>;
  genres: CrudResource<Genre>;
  movies: CrudResource<Movie, MovieWriteInput>;
  rooms: CrudResource<Room>;
  pricingRules: Pick<CrudResource<PricingRule>, 'list' | 'get' | 'update'>;
}
