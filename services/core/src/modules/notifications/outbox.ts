import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import { notificationSchema } from '../../../../shared/notification.schemas.js';

function key(secret: string) {
  if (Buffer.byteLength(secret) < 32) throw Error('Notification encryption secret is too short');
  return Buffer.from(hkdfSync('sha256', secret, '', 'core-notification-outbox-v1', 32));
}
export function encryptPayload(value: unknown, secret: string) {
  const iv = randomBytes(12),
    c = createCipheriv('aes-256-gcm', key(secret), iv);
  const body = Buffer.concat([c.update(JSON.stringify(value)), c.final()]);
  return {
    encrypted: true,
    iv: iv.toString('base64'),
    tag: c.getAuthTag().toString('base64'),
    body: body.toString('base64'),
  };
}
export function decryptPayload(value: Record<string, unknown>, secret: string): unknown {
  if (value.encrypted !== true) return value;
  const d = createDecipheriv('aes-256-gcm', key(secret), Buffer.from(String(value.iv), 'base64'));
  d.setAuthTag(Buffer.from(String(value.tag), 'base64'));
  return JSON.parse(
    Buffer.concat([d.update(Buffer.from(String(value.body), 'base64')), d.final()]).toString(),
  );
}
export async function enqueueAuthNotification(
  db: Knex,
  input: {
    userId: string;
    to: string;
    type: 'email_verification' | 'password_reset';
    link: string;
    tokenHash: string;
    secret: string;
  },
) {
  const token = await db('auth.one_time_tokens')
    .where({ token_hash: input.tokenHash })
    .first('expires_at');
  if (!token) throw Error('Auth token missing');
  await db('core.notification_outbox')
    .insert({
      event_key: `${input.type}:${input.userId}:${input.tokenHash}`,
      type: input.type,
      recipient: input.to,
      subject_id: input.userId,
      auth_token_hash: input.tokenHash,
      payload: encryptPayload({ link: input.link }, input.secret),
      expires_at: token.expires_at,
    })
    .onConflict('event_key')
    .ignore();
}
export interface DispatchOptions {
  url: string;
  key: string | undefined;
  secret: string;
  fetcher?: typeof fetch;
  now?: () => number;
}
type Row = {
  id: string;
  type: string;
  recipient: string;
  payload: Record<string, unknown>;
  expires_at: Date;
  auth_token_hash: string | null;
  subject_id: string | null;
  attempts: number;
  lease_id: string;
};
export async function processNotifications(db: Knex, options: DispatchOptions) {
  if (!options.key) return { accepted: 0, deferred: 0 };
  let accepted = 0,
    deferred = 0;
  for (let batch = 0; batch < 10; batch++) {
    const lease = randomUUID();
    const row: Row | undefined = await db.transaction(async (trx) => {
      const due = await trx('core.notification_outbox')
        .whereIn('status', ['queued', 'retrying'])
        .where('next_attempt_at', '<=', trx.fn.now())
        .where((q) => q.whereNull('lease_until').orWhere('lease_until', '<', trx.fn.now()))
        .orderBy('created_at')
        .limit(1)
        .forUpdate()
        .skipLocked()
        .first('id');
      if (!due) return undefined;
      const [claimed] = await trx('core.notification_outbox')
        .where({ id: due.id })
        .update({
          lease_id: lease,
          lease_until: trx.raw("clock_timestamp()+interval '60 seconds'"),
        })
        .returning('*');
      return claimed;
    });
    if (!row) break;
    const record = () => db('core.notification_outbox').where({ id: row.id, lease_id: lease });
    async function finish(status: string) {
      await record().update({
        status,
        payload: {},
        auth_token_hash: null,
        lease_id: null,
        lease_until: null,
        ...(status === 'sent' ? { accepted_at: db.fn.now() } : {}),
      });
    }
    try {
      if (row.expires_at.getTime() <= (options.now ?? Date.now)()) {
        await finish('expired');
        continue;
      }
      if (row.auth_token_hash) {
        const active = await db('auth.one_time_tokens')
          .where({ token_hash: row.auth_token_hash })
          .whereNull('used_at')
          .where('expires_at', '>', db.fn.now())
          .first('id');
        if (!active) {
          await finish('cancelled');
          continue;
        }
      }
      let ticketShowtimeId: string | undefined;
      if (row.subject_id && ['ticket_issued', 'payment_requested'].includes(row.type)) {
        const b = await db('core.bookings')
          .where({ id: row.subject_id })
          .first('status', 'showtime_id');
        if (
          !b ||
          (row.type === 'ticket_issued'
            ? !['paid', 'checked_in'].includes(b.status)
            : b.status !== 'pending')
        ) {
          await finish('cancelled');
          continue;
        }
        if (row.type === 'ticket_issued') ticketShowtimeId = b.showtime_id;
      }
      if (row.subject_id && row.type === 'payment_requested') {
        const binding = await db('core.booking_payments')
          .where({ booking_id: row.subject_id })
          .first('status', 'cancel_requested');
        if (!binding || binding.status !== 'pending' || binding.cancel_requested) {
          await finish('cancelled');
          continue;
        }
      }
      if (row.subject_id && ['refund_requested', 'refund_attention'].includes(row.type)) {
        const refund = await db('core.booking_refunds')
          .where({ booking_id: row.subject_id })
          .first('refunded_at');
        if (!refund || refund.refunded_at) {
          await finish('cancelled');
          continue;
        }
      }
      const payload = decryptPayload(row.payload, options.secret);
      const data =
        ticketShowtimeId && payload && typeof payload === 'object'
          ? { ...payload, showtimeId: ticketShowtimeId }
          : payload;
      const parsed = notificationSchema.safeParse({
        eventId: row.id,
        type: row.type,
        to: row.recipient,
        expiresAt: row.expires_at.toISOString(),
        data,
      });
      if (!parsed.success) {
        await finish('failed');
        continue;
      }
      const response = await (options.fetcher ?? fetch)(
        new URL('/api/v1/notifications/email', options.url),
        {
          method: 'POST',
          redirect: 'error',
          headers: {
            'Content-Type': 'application/json',
            'X-Service-Key': options.key,
            'X-Request-ID': row.id,
            'X-Correlation-ID': row.id,
          },
          body: JSON.stringify(parsed.data),
          signal: AbortSignal.timeout(30000),
        },
      );
      const body = (await response.json().catch(() => null)) as {
        success?: boolean;
        data?: { status?: string; eventId?: string };
        error?: { code?: string };
      } | null;
      if (
        response.ok &&
        body?.success &&
        body.data?.status === 'accepted' &&
        body.data.eventId === row.id
      ) {
        await db.transaction(async (trx) => {
          const changed = await trx('core.notification_outbox')
            .where({ id: row.id, lease_id: lease })
            .update({
              status: 'sent',
              payload: {},
              auth_token_hash: null,
              accepted_at: trx.fn.now(),
              lease_id: null,
              lease_until: null,
            });
          if (changed && row.type === 'ticket_issued')
            await trx('core.bookings')
              .where({ id: row.subject_id })
              .update({ ticket_sent_at: trx.fn.now() });
        });
        accepted++;
      } else if (response.status === 503 && body?.error?.code === 'EMAIL_NOT_CONFIGURED') {
        await record().update({
          status: 'retrying',
          next_attempt_at: db.raw("clock_timestamp()+interval '60 seconds'"),
          last_error: 'EMAIL_NOT_CONFIGURED',
          lease_id: null,
          lease_until: null,
        });
        deferred++;
      } else if (response.status === 410) {
        await finish('expired');
      } else if ([400, 422].includes(response.status)) {
        await finish('failed');
      } else throw Error('NOTIFICATION_UNAVAILABLE');
    } catch {
      const attempts = row.attempts + 1;
      const final = attempts >= 8;
      await record().update({
        status: final ? 'failed' : 'retrying',
        attempts,
        next_attempt_at: db.raw("clock_timestamp()+(? * interval '1 second')", [
          Math.min(900, 15 * 2 ** attempts),
        ]),
        last_error: 'NOTIFICATION_UNAVAILABLE',
        lease_id: null,
        lease_until: null,
        ...(final ? { payload: {}, auth_token_hash: null } : {}),
      });
      deferred++;
    }
  }
  return { accepted, deferred };
}
