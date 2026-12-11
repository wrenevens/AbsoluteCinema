import type { Branch, Genre, ListQuery, Movie, Paged, PricingRule, Room } from './types';

export interface ReadResource<T> {
  list(query?: ListQuery): Promise<Paged<T>>;
  get(id: string): Promise<T | null>;
}

export interface CrudResource<T> extends ReadResource<T> {
  create(input: Partial<T>): Promise<T>;
  update(id: string, input: Partial<T>): Promise<T>;
  remove(id: string): Promise<void>;
}

export interface AdminApi {
  branches: CrudResource<Branch>;
  genres: CrudResource<Genre>;
  movies: CrudResource<Movie>;
  rooms: CrudResource<Room>;
  pricingRules: Pick<CrudResource<PricingRule>, 'list' | 'get' | 'update'>;
}
