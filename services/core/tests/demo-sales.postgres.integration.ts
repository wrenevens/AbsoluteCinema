import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { populateDemoSales } from '../scripts/demo-sales.js';
import { db } from '../src/db.js';
import { readAnalytics } from '../src/modules/reports/analytics.repository.js';

const rollback = new Error('Roll back demo sales test fixtures');
try {
  await db.transaction(async (trx) => {
    const existingEvent = randomUUID();
    const contact = 'demo-sales@example.test';
    await trx('core.notification_outbox').insert({
      event_key: existingEvent,
      type: 'refund_requested',
      recipient: contact,
      payload: {},
      expires_at: trx.raw("now() + interval '1 day'"),
    });
    const first = await populateDemoSales(trx);
    assert.ok(first.showtimesAdded > 0);
    assert.ok(first.bookingsAdded > 0);
    assert.ok(first.refundsAdded > 0);
    assert.equal((Date.parse(first.to) - Date.parse(first.from)) / 86_400_000 + 1, 365);

    const report = await readAnalytics(trx, {
      from: first.from,
      to: first.to,
      status: 'completed',
      granularity: 'day',
      page: 1,
      limit: 1,
    });
    const demoRefunds = await trx('core.booking_refunds as refunds')
      .join('core.bookings as bookings', 'bookings.id', 'refunds.booking_id')
      .where('bookings.contact_email', contact)
      .sum({ amount: 'refunds.amount' })
      .first();
    const demoSeats = await trx('core.booking_seats as seats')
      .join('core.bookings as bookings', 'bookings.id', 'seats.booking_id')
      .where({ 'bookings.contact_email': contact, 'seats.active': true })
      .count({ count: '*' })
      .first();
    assert.equal(report.totals.showtimes, first.showtimesAdded);
    assert.equal(report.totals.sold, Number(demoSeats?.count));
    assert.equal(report.totals.refunded, Number(demoRefunds?.amount));
    assert.equal(report.totals.revenue, report.totals.gross - report.totals.refunded);
    assert.ok(report.totals.occupancy > 0 && report.totals.occupancy < 100);
    assert.equal(report.timeSeries[0].label, first.from);
    assert.equal(report.timeSeries.at(-1)?.label, first.to);

    assert.deepEqual(await populateDemoSales(trx), {
      from: first.from,
      to: first.to,
      showtimesAdded: 0,
      bookingsAdded: 0,
      refundsAdded: 0,
    });
    assert.deepEqual(
      await trx('core.notification_outbox').where('recipient', contact).pluck('event_key'),
      [existingEvent],
    );
    throw rollback;
  });
} catch (error) {
  if (error !== rollback) throw error;
} finally {
  await db.destroy();
}
