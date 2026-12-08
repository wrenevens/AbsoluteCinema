import type {
  Activity,
  AnalyticsResult,
  AuditLog,
  Booking,
  Branch,
  CalendarDay,
  CalendarEvent,
  Combo,
  Concession,
  Customer,
  Employee,
  Genre,
  ListQuery,
  Movie,
  Paged,
  PricingRule,
  Room,
  Showtime,
  Surcharge,
  SystemSettings,
  Ticket,
} from './types';
import type { AdminApi, CrudResource } from './contracts';
import * as seed from '../data/portal';

const branches = seed.branches as unknown as Branch[];
const genres = seed.genres as unknown as Genre[];
const movies = seed.movies as unknown as Movie[];
const rooms = seed.rooms as unknown as Room[];
const showtimes = seed.showtimes as unknown as Showtime[];
const pricingRules = seed.pricingRules as unknown as PricingRule[];
const surcharges = seed.surcharges as unknown as Surcharge[];
const bookings = seed.bookings as unknown as Booking[];
const tickets = seed.tickets as unknown as Ticket[];
const concessions = seed.concessions as unknown as Concession[];
const combos = seed.combos as unknown as Combo[];
const customers = seed.customers as unknown as Customer[];
const employees = seed.employees as unknown as Employee[];
const auditLogs = seed.auditLogs as unknown as AuditLog[];
const activities = seed.activities as unknown as Activity[];
const calendarDays = seed.calendarDays as unknown as CalendarDay[];
const calendarEvents = seed.calendarEvents as unknown as CalendarEvent[];
const settings = seed.systemSettings as unknown as SystemSettings;

const RESERVED_QUERY_KEYS = new Set(['search', 'page', 'limit', 'branchId', 'sortBy', 'sortOrder']);

function toPage<T>(items: T[], query: ListQuery = {}): Paged<T> {
  const page = Math.max(1, Number(query.page ?? 1));
  const limit = Math.max(1, Number(query.limit ?? 100));
  const search = String(query.search ?? '')
    .trim()
    .toLocaleLowerCase('vi-VN');

  let filtered = items as Array<T & Record<string, unknown>>;

  if (query.branchId && query.branchId !== 'all') {
    filtered = filtered.filter((item) => {
      const branchId = item.branchId;
      return branchId === undefined || branchId === 'all' || branchId === query.branchId;
    });
  }

  for (const [key, value] of Object.entries(query)) {
    if (RESERVED_QUERY_KEYS.has(key) || value === undefined || value === 'all') continue;
    filtered = filtered.filter((item) => {
      const current = item[key];
      if (Array.isArray(current)) return current.map(String).includes(String(value));
      return current === undefined || String(current) === String(value);
    });
  }

  if (search) {
    filtered = filtered.filter((item) =>
      Object.values(item).some((value) =>
        String(value ?? '')
          .toLocaleLowerCase('vi-VN')
          .includes(search),
      ),
    );
  }

  const totalItems = filtered.length;
  const start = (page - 1) * limit;
  return {
    items: filtered.slice(start, start + limit) as unknown as T[],
    meta: {
      page,
      limit,
      totalItems,
      totalPages: totalItems === 0 ? 0 : Math.ceil(totalItems / limit),
    },
  };
}

function nextId(prefix: string, rows: Array<{ id: string }>): string {
  const highest = rows.reduce((max, row) => {
    const numeric = Number(String(row.id).replace(/\D/g, ''));
    return Number.isFinite(numeric) ? Math.max(max, numeric) : max;
  }, 0);
  return `${prefix}-${String(highest + 1).padStart(3, '0')}`;
}

function createCrud<T extends { id: string }>(
  rows: T[],
  prefix: string,
  options: { searchKeys?: Array<keyof T> } = {},
): CrudResource<T> {
  return {
    async list(query: ListQuery = {}) {
      if (options.searchKeys?.length && query.search) {
        const search = String(query.search).toLocaleLowerCase('vi-VN');
        const filtered = rows.filter((row) =>
          options.searchKeys!.some((key) =>
            String(row[key] ?? '')
              .toLocaleLowerCase('vi-VN')
              .includes(search),
          ),
        );
        return toPage(filtered, { ...query, search: undefined });
      }
      return toPage(rows, query);
    },
    async get(id: string) {
      return rows.find((row) => row.id === id) ?? null;
    },
    async create(input) {
      const entity = { ...input, id: nextId(prefix, rows) } as T;
      rows.push(entity);
      return entity;
    },
    async update(id: string, input) {
      const entity = rows.find((row) => row.id === id);
      if (!entity) throw new Error(`${prefix} ${id} not found`);
      Object.assign(entity, input);
      return entity;
    },
    async remove(id: string) {
      const index = rows.findIndex((row) => row.id === id);
      if (index >= 0) rows.splice(index, 1);
    },
  };
}

/**
 * Default adapter: synchronous seed data behind an async API shape, so pages
 * do not need to know whether the data came from a mock or an HTTP call.
 */
export function createMockAdminApi(): AdminApi {
  const bookingResource: CrudResource<Booking> = createCrud(bookings, 'BK');
  const ticketResource: CrudResource<Ticket> = createCrud(tickets, 'TK');
  const showtimeResource = createCrud(showtimes, 'ST', { searchKeys: ['movie', 'branch', 'room'] });

  return {
    source: 'mock',

    branches: createCrud(branches, 'CN', { searchKeys: ['name', 'address', 'city', 'email'] }),
    genres: createCrud(genres, 'TL', { searchKeys: ['name', 'description'] }),
    movies: createCrud(movies, 'MV', { searchKeys: ['title', 'director', 'cast'] }),
    rooms: createCrud(rooms, 'PH', { searchKeys: ['name', 'branch', 'format'] }),
    showtimes: {
      ...showtimeResource,
      transition: (id, status) => showtimeResource.update(id, { status }),
    },
    pricingRules: createCrud(pricingRules, 'PR', { searchKeys: ['name', 'seatType', 'format'] }),
    surcharges: createCrud(surcharges, 'PC', { searchKeys: ['name', 'type'] }),
    concessions: createCrud(concessions, 'CB', { searchKeys: ['name', 'category'] }),
    combos: createCrud(combos, 'CM', { searchKeys: ['name', 'items'] }),
    customers: createCrud(customers, 'KH', { searchKeys: ['name', 'phone', 'email'] }),
    employees: createCrud(employees, 'NV', { searchKeys: ['name', 'role', 'branch', 'phone'] }),

    bookings: {
      ...bookingResource,
      async cancel(id: string) {
        const booking = bookings.find((item) => item.id === id);
        if (!booking) throw new Error(`Booking ${id} not found`);
        booking.status = 'cancelled';
        booking.payment = 'refunded';
        return booking;
      },
    },

    tickets: {
      ...ticketResource,
      async checkIn(id: string) {
        const ticket = tickets.find((item) => item.id === id);
        if (!ticket) throw new Error(`Ticket ${id} not found`);
        ticket.status = 'checked-in';
        return ticket;
      },
    },

    auditLogs: {
      ...createCrud(auditLogs, 'NK'),
      async activities() {
        return activities;
      },
    },

    calendar: {
      async days() {
        return calendarDays;
      },
      async events(query = {}) {
        if (!query.branchId || query.branchId === 'all') return calendarEvents;
        return calendarEvents.filter((event) => event.branchId === query.branchId);
      },
    },

    settings: {
      async get() {
        return { ...settings };
      },
      async update(input: Partial<SystemSettings>) {
        Object.assign(settings, input);
        return { ...settings };
      },
    },

    analytics: {
      async query(query = {}) {
        return seed.queryAnalytics(query) as unknown as AnalyticsResult;
      },
    },
  };
}
