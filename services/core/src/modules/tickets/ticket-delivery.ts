import type { Knex } from 'knex';
import { config } from '../../config.js';

async function sendTicket(payload: object) {
  const key = config.notification.serviceKey;
  if (!key) throw new Error('Notification service key is missing.');
  const response = await fetch(new URL('/api/v1/notifications/email', config.notification.url), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Service-Key': key },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12_000),
  });
  const result = response.ok ? ((await response.json()) as { data?: { status?: string } }) : null;
  if (result?.data?.status !== 'sent') throw new Error('Ticket delivery was not confirmed.');
}

export async function processTicketEmails(db: Knex, send = sendTicket) {
  let sent = 0;
  let deferred = 0;
  for (let index = 0; index < 10; index += 1) {
    const outcome = await db.transaction(async (trx) => {
      const ticket = await trx('core.bookings as b')
        .join('core.showtimes as st', 'st.id', 'b.showtime_id')
        .join('core.movies as m', 'm.id', 'st.movie_id')
        .join('core.cinemas as c', 'c.id', 'st.cinema_id')
        .join('core.auditoriums as a', 'a.id', 'st.auditorium_id')
        .whereNull('b.ticket_sent_at')
        .whereIn('b.status', ['paid', 'checked_in'])
        .whereNot('st.status', 'cancelled')
        .where('st.end_time', '>', trx.fn.now())
        .where('b.ticket_retry_at', '<=', trx.fn.now())
        .orderBy('b.ticket_retry_at')
        .orderBy('b.id')
        .forUpdate('b')
        .skipLocked()
        .first({
          bookingId: 'b.id',
          showtimeId: 'b.showtime_id',
          to: 'b.contact_email',
          bookingCode: 'b.code',
          qrToken: 'b.qr_token',
          movieTitle: 'm.title',
          cinemaName: 'c.name',
          auditoriumName: 'a.name',
          startsAt: 'st.start_time',
          endsAt: 'st.end_time',
        });
      if (!ticket) return null;
      const booking = trx('core.bookings').where('id', ticket.bookingId);
      const seats = await trx('core.booking_seats as bs')
        .join('core.seats as s', 's.id', 'bs.seat_id')
        .where('bs.booking_id', ticket.bookingId)
        .orderBy('s.row_no')
        .orderBy('s.col_no')
        .select({ rowNo: 's.row_no', colNo: 's.col_no' });
      try {
        await send({
          ...ticket,
          startsAt: ticket.startsAt.toISOString(),
          endsAt: ticket.endsAt.toISOString(),
          seats,
        });
      } catch {
        await booking.update({
          ticket_retry_at: trx.raw("clock_timestamp() + interval '1 minute'"),
        });
        return 'deferred';
      }
      await booking.update({ ticket_sent_at: trx.fn.now() });
      return 'sent';
    });
    if (!outcome) break;
    if (outcome === 'sent') sent += 1;
    else deferred += 1;
  }
  return { sent, deferred };
}
