import type {
  Activity,
  AnalyticsQuery,
  AnalyticsResult,
  AuditLog,
  Booking,
  Branch,
  CalendarDay,
  CalendarEvent,
  Combo,
  Concession,
  CreateInput,
  Customer,
  Employee,
  Genre,
  ListQuery,
  Movie,
  Paged,
  PricingRule,
  Room,
  Showtime,
  ShowtimeTransition,
  Surcharge,
  SystemSettings,
  Ticket,
  UpdateInput,
} from './types';

/**
 * The admin data contract.
 *
 * This is the "door" the backend can implement against. Each resource mirrors
 * the UI's needs, not necessarily a single REST endpoint: an adapter is free to
 * aggregate or derive fields (for example `Movie.genres` names from genre IDs,
 * or `Room.capacity` from the auditorium width/height).
 *
 * Implementations:
 * - `./mock.ts` — seeded in-memory data used by default.
 * - `./http.ts` — Core API adapter; partially implemented while the backend is
 *   still under construction. Unimplemented domains reject with
 *   `AdminApiNotImplementedError`.
 *
 * Pagination follows the Core convention:
 * `{ page, limit, totalItems, totalPages }`.
 */
export interface ReadResource<T> {
  list(query?: ListQuery): Promise<Paged<T>>;
  get(id: string): Promise<T | null>;
}

export interface WriteResource<T> {
  create(input: CreateInput<T>): Promise<T>;
  update(id: string, input: UpdateInput<T>): Promise<T>;
  remove(id: string): Promise<void>;
}

export type CrudResource<T> = ReadResource<T> & WriteResource<T>;

export interface AdminApi {
  /** Where this instance gets its data from. */
  readonly source: 'mock' | 'http';

  branches: CrudResource<Branch>;
  genres: CrudResource<Genre>;
  movies: CrudResource<Movie>;
  rooms: CrudResource<Room>;
  showtimes: CrudResource<Showtime> & {
    transition(id: string, status: ShowtimeTransition): Promise<Showtime>;
  };
  pricingRules: CrudResource<PricingRule>;
  surcharges: CrudResource<Surcharge>;
  concessions: CrudResource<Concession>;
  combos: CrudResource<Combo>;
  customers: CrudResource<Customer>;
  employees: CrudResource<Employee>;

  bookings: ReadResource<Booking> & {
    cancel(id: string): Promise<Booking>;
  };

  tickets: ReadResource<Ticket> & {
    checkIn(id: string): Promise<Ticket>;
  };

  auditLogs: ReadResource<AuditLog> & {
    activities(): Promise<Activity[]>;
  };

  calendar: {
    days(): Promise<CalendarDay[]>;
    events(query?: { branchId?: string }): Promise<CalendarEvent[]>;
  };

  settings: {
    get(): Promise<SystemSettings>;
    update(input: Partial<SystemSettings>): Promise<SystemSettings>;
  };

  analytics: {
    query(query?: AnalyticsQuery): Promise<AnalyticsResult>;
  };
}

/** Thrown by adapters for domains the backend has not shipped yet. */
export class AdminApiNotImplementedError extends Error {
  readonly domain: string;

  constructor(domain: string) {
    super(`Admin API domain is not implemented yet: ${domain}`);
    this.name = 'AdminApiNotImplementedError';
    this.domain = domain;
  }
}
