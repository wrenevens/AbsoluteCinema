import type { Knex } from 'knex';
import { describe, expect, it, vi } from 'vitest';
import {
  decryptPayload,
  encryptPayload,
  enqueueAuthNotification,
  processNotifications,
} from '../src/modules/notifications/outbox.js';

const secret = 'fixture-notification-secret-at-least-32-bytes';
const input = {
  userId: 'user-1',
  to: 'customer@example.test',
  type: 'email_verification',
  link: 'https://example.test/verify?token=fixture',
  tokenHash: 'fixture-token-hash',
  secret,
} as const;

function outboxDatabase(token?: { expires_at: Date }) {
  const first = vi.fn().mockResolvedValue(token);
  const where = vi.fn().mockReturnValue({ first });
  const ignore = vi.fn().mockResolvedValue(undefined);
  const onConflict = vi.fn().mockReturnValue({ ignore });
  const insert = vi
    .fn<(row: { payload: Record<string, unknown> }) => { onConflict: typeof onConflict }>()
    .mockReturnValue({ onConflict });
  const db = vi.fn((table: string) => {
    if (table === 'auth.one_time_tokens') return { where };
    if (table === 'core.notification_outbox') return { insert };
    throw new Error('Unexpected table: ' + table);
  });
  return { db: db as unknown as Knex, where, first, insert, onConflict, ignore };
}

describe('Notifications unit', () => {
  it('round-trips the structured payload with Vietnamese text', () => {
    const payload = { subject: 'Xác thực tài khoản', links: [input.link], attempts: 2 };
    expect(decryptPayload(encryptPayload(payload, secret), secret)).toEqual(payload);
  });

  it('retains existing unencrypted outbox rows', () => {
    const payload = { link: input.link };
    expect(decryptPayload(payload, secret)).toBe(payload);
  });

  it('enforces the minimum secret length in bytes', () => {
    expect(() => encryptPayload({}, 'ế'.repeat(10))).toThrow(
      'Notification encryption secret is too short',
    );
    const boundary = 'ế'.repeat(10) + 'ab';
    expect(decryptPayload(encryptPayload({}, boundary), boundary)).toEqual({});
  });

  it('does not touch the database or fetcher if dispatch is not configured', async () => {
    const db = vi.fn();
    const fetcher = vi.fn();
    await expect(
      processNotifications(db as unknown as Knex, {
        url: 'https://example.test',
        key: undefined,
        secret,
        fetcher,
      }),
    ).resolves.toEqual({ accepted: 0, deferred: 0 });
    expect(db).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('does not insert an event when its originating token is missing', async () => {
    const fixture = outboxDatabase();
    await expect(enqueueAuthNotification(fixture.db, input)).rejects.toThrow('Auth token missing');
    expect(fixture.where).toHaveBeenCalledWith({ token_hash: input.tokenHash });
    expect(fixture.insert).not.toHaveBeenCalled();
  });

  it('copies the token expiry and recipient to the queued event', async () => {
    const expiry = new Date('2026-12-25T00:00:00Z');
    const fixture = outboxDatabase({ expires_at: expiry });
    await enqueueAuthNotification(fixture.db, input);
    expect(fixture.first).toHaveBeenCalledWith('expires_at');
    expect(fixture.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        type: input.type,
        recipient: input.to,
        subject_id: input.userId,
        auth_token_hash: input.tokenHash,
        expires_at: expiry,
      }),
    );
  });

  it('stores the action link in the encrypted payload', async () => {
    const fixture = outboxDatabase({ expires_at: new Date('2026-12-25T00:00:00Z') });
    await enqueueAuthNotification(fixture.db, input);
    const payload = fixture.insert.mock.calls[0][0].payload;
    expect(payload.encrypted).toBe(true);
    expect(JSON.stringify(payload)).not.toContain(input.link);
    expect(decryptPayload(payload, secret)).toEqual({ link: input.link });
  });

  it('ignores conflicts on the deterministic password-reset event key', async () => {
    const fixture = outboxDatabase({ expires_at: new Date('2026-12-25T00:00:00Z') });
    await enqueueAuthNotification(fixture.db, { ...input, type: 'password_reset' });
    expect(fixture.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        event_key: `password_reset:${input.userId}:${input.tokenHash}`,
      }),
    );
    expect(fixture.onConflict).toHaveBeenCalledWith('event_key');
    expect(fixture.ignore).toHaveBeenCalledOnce();
  });
});
