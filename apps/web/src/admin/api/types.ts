/**
 * Admin-facing DTOs.
 *
 * These are the shapes the portal UI consumes. They are deliberately UI-shaped
 * (names, labels and derived fields included) so the backend can implement the
 * contract in `contracts.ts` without leaking persistence concerns into pages.
 */

export type EntityId = string;

export interface Branch {
  id: EntityId;
  name: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  hours: string;
  rooms: number;
  status: string;
  updatedAt: string;
  image: string;
}

export interface Genre {
  id: EntityId;
  name: string;
  description: string;
  movieCount: number;
  status: string;
}

export interface Movie {
  id: EntityId;
  title: string;
  duration: number;
  director: string;
  cast: string;
  genres: string[];
  releaseDate: string;
  language: string;
  rating: string;
  status: string;
  revenue: number;
  tickets: number;
  image: string;
  description: string;
  trailer: string;
}

export interface Room {
  id: EntityId;
  branchId: EntityId;
  branch: string;
  name: string;
  format: string;
  capacity: number;
  seatMap: string;
  status: string;
  occupied: number;
}

export interface Showtime {
  id: EntityId;
  movieId: EntityId;
  movie: string;
  branchId: EntityId;
  branch: string;
  room: string;
  roomId?: EntityId | null;
  start: string;
  end?: string;
  format: string;
  status: string;
  sold: number | null;
  capacity: number | null;
  price: number | null;
}

export type ShowtimeTransition = 'scheduled' | 'on-sale' | 'started' | 'completed';

export interface PricingRule {
  id: EntityId;
  name: string;
  branch: string;
  seatType: string;
  format: string;
  price: number;
  status: string;
  effectiveFrom: string;
}

export interface Surcharge {
  id: EntityId;
  name: string;
  type: string;
  value: string;
  branch: string;
  status: string;
}

export interface Booking {
  id: EntityId;
  code: string;
  customer: string;
  phone: string;
  movie: string;
  showtime: string;
  branch: string;
  seats: string;
  amount: number;
  payment: string;
  status: string;
  createdAt: string;
}

export interface Ticket {
  id: EntityId;
  code: string;
  bookingCode: string;
  branchId: EntityId;
  customer: string;
  movie: string;
  showtime: string;
  seat: string;
  status: string;
}

export interface Concession {
  id: EntityId;
  name: string;
  category: string;
  price: number;
  stock: number;
  status: string;
  image: string;
}

export interface Combo {
  id: EntityId;
  name: string;
  items: string;
  price: number;
  status: string;
}

export interface Customer {
  id: EntityId;
  name: string;
  phone: string;
  email: string;
  bookings: number;
  spent: number;
  status: string;
}

export interface Employee {
  id: EntityId;
  name: string;
  role: string;
  branch: string;
  shift: string;
  phone: string;
  status: string;
}

export interface AuditLog {
  id: EntityId;
  time: string;
  actor: string;
  action: string;
  target: string;
  ip: string;
  result: string;
}

export interface Activity {
  id: EntityId;
  actor: string;
  action: string;
  target: string;
  time: string;
}

export interface CalendarDay {
  date: string;
  label: string;
  day: string;
}

export interface CalendarEvent {
  id: EntityId;
  branchId: EntityId;
  date: string;
  room: string;
  time: string;
  title: string;
  status: string;
}

export interface SystemSettings {
  cinemaName: string;
  timezone: string;
  currency: string;
  language: string;
  openingHour: string;
  closingHour: string;
  onlineBooking: boolean;
  qrCheckIn: boolean;
  autoCancelMinutes: number;
  emailNotifications: boolean;
  smsNotifications: boolean;
}

export type SeatCell = string;

export interface SeatLayout {
  rows: number;
  columns: number;
  cells: SeatCell[][];
}

/** Aggregated performance row used by reports. */
export interface PerformanceRecord {
  id: string;
  date: string;
  branchId: EntityId;
  branch: string;
  movieId: EntityId;
  movie: string;
  format: string;
  status: string;
  capacity: number;
  sold: number;
  issued: number;
  gross: number;
  refunded: number;
  revenue: number;
  confirmed: number;
}

export interface AnalyticsSummary {
  revenue: number;
  gross: number;
  refunded: number;
  tickets: number;
  sold: number;
  capacity: number;
  occupancy: number;
  confirmed: number;
  showtimes: number;
}

export interface AnalyticsGroup extends AnalyticsSummary {
  key: string;
  label: string;
}

export interface AnalyticsResult {
  bounds: { from: string; to: string };
  records: PerformanceRecord[];
  totals: AnalyticsSummary;
  timeSeries: AnalyticsGroup[];
  byBranch: AnalyticsGroup[];
  byMovie: AnalyticsGroup[];
  byFormat: AnalyticsGroup[];
  byStatus: AnalyticsGroup[];
}

export interface AnalyticsQuery {
  range?: string;
  from?: string;
  to?: string;
  branchId?: string;
  movieId?: string;
  format?: string;
  status?: string;
  granularity?: 'auto' | 'day' | 'week' | 'month' | string;
}

/* -------------------------------------------------------------------------- */
/* Query / result envelopes                                                    */
/* -------------------------------------------------------------------------- */

export type QueryValue = string | number | boolean | undefined;

export interface ListQuery {
  search?: string;
  page?: number;
  limit?: number;
  branchId?: string;
  [key: string]: QueryValue;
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

/* -------------------------------------------------------------------------- */
/* Write payloads                                                              */
/* -------------------------------------------------------------------------- */

export type CreateInput<T> = Omit<T, 'id'>;
export type UpdateInput<T> = Partial<Omit<T, 'id'>>;
