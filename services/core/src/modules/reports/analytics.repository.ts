import type { Knex } from 'knex';

export const cinemaTimeZone = 'Asia/Ho_Chi_Minh';

export interface AnalyticsFilters {
  from: string;
  to: string;
  cinemaId?: string;
  movieId?: string;
  format?: string;
  status?: string;
  granularity: 'day' | 'week' | 'month';
  page: number;
  limit: number;
}

const emptySummary = {
  showtimes: 0,
  capacity: 0,
  sold: 0,
  tickets: 0,
  confirmed: 0,
  gross: 0,
  refunded: 0,
  revenue: 0,
  occupancy: 0,
};

type Group = typeof emptySummary & {
  kind: 'total' | 'timeSeries' | 'byBranch' | 'byMovie' | 'byFormat' | 'byStatus';
  key: string;
  label: string;
};

export async function readAnalytics(db: Knex, filters: AnalyticsFilters) {
  const { from, to, cinemaId, movieId, format, status, granularity, page, limit } = filters;
  const showtimes = db('core.showtimes as st')
    .join('core.cinemas as c', 'c.id', 'st.cinema_id')
    .join('core.movies as m', 'm.id', 'st.movie_id')
    .select('st.*', 'c.name as cinema_name', 'm.title as movie_title')
    .whereRaw('st.start_time >= (cast(? as date)::timestamp AT TIME ZONE ?)', [
      from,
      cinemaTimeZone,
    ])
    .whereRaw('st.start_time < ((cast(? as date) + 1)::timestamp AT TIME ZONE ?)', [
      to,
      cinemaTimeZone,
    ]);
  if (cinemaId) showtimes.where('st.cinema_id', cinemaId);
  if (movieId) showtimes.where('st.movie_id', movieId);
  if (format) showtimes.where('st.format', format);
  if (status) showtimes.where('st.status', status);

  const result = await db.raw<{ rows: { records: unknown[]; groups: Group[] }[] }>(
    `
    WITH selected AS (?),
    sales AS (
      SELECT b.showtime_id,
        count(*) FILTER (WHERE b.status IN ('paid', 'checked_in')) AS confirmed,
        sum(seats.count) AS issued,
        sum(seats.sold) FILTER (WHERE b.status IN ('paid', 'checked_in')) AS sold,
        sum(b.total_amount) AS gross,
        sum(r.amount) FILTER (WHERE r.refunded_at IS NOT NULL) AS refunded
      FROM selected st
      JOIN core.bookings b ON b.showtime_id = st.id
      LEFT JOIN core.booking_refunds r ON r.booking_id = b.id
      CROSS JOIN LATERAL (
        SELECT count(*) AS count, count(*) FILTER (WHERE bs.active) AS sold
        FROM core.booking_seats bs WHERE bs.booking_id = b.id
      ) seats
      WHERE b.paid_at IS NOT NULL
      GROUP BY b.showtime_id
    ),
    metrics AS (
      SELECT st.id, st.start_time,
        to_char(st.start_time AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS date,
        to_char(date_trunc(?, st.start_time AT TIME ZONE 'Asia/Ho_Chi_Minh'), ?) AS bucket,
        st.cinema_id AS "branchId", st.cinema_name AS branch,
        st.movie_id AS "movieId", st.movie_title AS movie,
        st.format, st.status,
        CASE WHEN st.status IN ('draft', 'scheduled', 'cancelled') THEN 0
          ELSE coalesce(st.sales_capacity, fallback.count, 0)
        END AS capacity,
        CASE WHEN st.status = 'cancelled' THEN 0 ELSE coalesce(s.sold, 0) END AS sold,
        coalesce(s.issued, 0) AS issued,
        coalesce(s.confirmed, 0) AS confirmed,
        coalesce(s.gross, 0) AS gross,
        coalesce(s.refunded, 0) AS refunded,
        coalesce(s.gross, 0) - coalesce(s.refunded, 0) AS revenue
      FROM selected st
      LEFT JOIN sales s ON s.showtime_id = st.id
      LEFT JOIN LATERAL (
        SELECT count(*) AS count FROM core.seats seat
        JOIN core.seat_prices p ON p.seat_type = seat.type AND p.format = st.format
        WHERE st.sales_capacity IS NULL AND seat.auditorium_id = st.auditorium_id
          AND seat.archived_at IS NULL
      ) fallback ON true
    ),
    aggregates AS (
      SELECT g.kind, g.key, g.label, count(*) AS showtimes,
        sum(m.capacity) AS capacity, sum(m.sold) AS sold, sum(m.issued) AS tickets,
        sum(m.confirmed) AS confirmed, sum(m.gross) AS gross, sum(m.refunded) AS refunded,
        sum(m.revenue) AS revenue,
        coalesce(round(100.0 * sum(m.sold) / nullif(sum(m.capacity), 0), 2), 0) AS occupancy
      FROM metrics m
      CROSS JOIN LATERAL (VALUES
        ('total', '', ''),
        ('timeSeries', m.bucket, m.bucket),
        ('byBranch', m."branchId"::text, m.branch),
        ('byMovie', m."movieId"::text, m.movie),
        ('byFormat', m.format::text, m.format::text),
        ('byStatus', m.status::text, m.status::text)
      ) g(kind, key, label)
      GROUP BY g.kind, g.key, g.label
    )
    SELECT coalesce((
        SELECT jsonb_agg(to_jsonb(r) - 'start_time' - 'bucket' ORDER BY r.start_time DESC, r.id)
        FROM (SELECT * FROM metrics ORDER BY start_time DESC, id LIMIT ? OFFSET ?) r
      ), '[]'::jsonb) AS records,
      coalesce((SELECT jsonb_agg(a ORDER BY a.key) FROM aggregates a), '[]'::jsonb) AS groups
  `,
    [
      showtimes,
      granularity,
      granularity === 'month' ? 'YYYY-MM' : 'YYYY-MM-DD',
      limit,
      (page - 1) * limit,
    ],
  );

  const { records, groups } = result.rows[0];
  const grouped = {
    timeSeries: [],
    byBranch: [],
    byMovie: [],
    byFormat: [],
    byStatus: [],
  } as Record<Exclude<Group['kind'], 'total'>, Omit<Group, 'kind'>[]>;
  let totals = emptySummary;
  for (const { kind, key, label, ...summary } of groups) {
    if (kind === 'total') totals = summary;
    else grouped[kind].push({ key, label, ...summary });
  }
  return { bounds: { from, to }, records, totals, ...grouped };
}
