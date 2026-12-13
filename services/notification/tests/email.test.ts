import express from 'express';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import QRCode from 'qrcode';
import { describe, expect, it, vi } from 'vitest';
import { createEmailRouter } from '../src/email.router.js';
import { renderNotification } from '../src/templates.js';
import { parseCheckInCode } from '../../shared/check-in-code.js';
import { notificationSchema } from '../../shared/notification.schemas.js';
import { errorHandler } from '../src/http/errors.js';
import { createEmailSender } from '../src/provider.js';

const secret = 'notification-test-key';
const details = {
  bookingId: randomUUID(),
  bookingCode: '1234567890',
  movieTitle: '<script>Movie</script>',
  cinemaName: 'Central',
  auditoriumName: 'Room 1',
  startsAt: '2041-06-01T12:00:00.000Z',
  endsAt: '2041-06-01T14:00:00.000Z',
  seats: [{ rowNo: 1, colNo: 2 }],
  amount: 170000,
  currency: 'VND',
  qrToken: 'a'.repeat(64),
  bankUrl: 'https://ap-bank.vercel.app/?pay=' + randomUUID(),
};
const base = () => ({
  eventId: randomUUID(),
  to: 'customer@example.test',
  expiresAt: '2041-06-01T14:00:00.000Z',
});
function fixture(deliveryConfigured = true) {
  const sendMail = vi.fn().mockResolvedValue({ accepted: ['customer@example.test'] });
  const app = express();
  app.use(express.json({ limit: '32kb' }));
  app.use(
    '/api/v1',
    createEmailRouter(
      { sendMail },
      {
        from: 'sender@example.test',
        key: secret,
        linkOrigins: ['http://localhost:5173'],
        paymentOrigins: ['https://ap-bank.vercel.app'],
        deliveryConfigured,
      },
    ),
  );
  app.use(errorHandler);
  return { sendMail, api: request(app) };
}
describe('Typed transactional email', () => {
  it.each(['typed', 'legacy'])(
    'includes an AC1 code when a %s ticket has a showtime ID',
    async (kind) => {
      using encodeQr = vi.spyOn(QRCode, 'toBuffer');
      const { api } = fixture();
      const showtimeId = randomUUID();
      const { amount: _amount, currency: _currency, bankUrl: _bankUrl, ...ticket } = details;
      const body =
        kind === 'typed'
          ? { ...base(), type: 'ticket_issued', data: { ...details, showtimeId } }
          : { ...ticket, showtimeId, to: 'customer@example.test' };
      await api
        .post('/api/v1/notifications/email')
        .set('X-Service-Key', secret)
        .send(body)
        .expect(200);
      const qrText = encodeQr.mock.calls[0][0] as string;
      expect(qrText).toContain(' | AC1:');
      expect(parseCheckInCode(qrText, '')).toEqual({ showtimeId, qrToken: details.qrToken });
    },
  );

  it.each([true, false])('preserves legacy ticket requests with endsAt=%s', async (hasEnd) => {
    const { api, sendMail } = fixture();
    const { amount: _amount, currency: _currency, bankUrl: _bankUrl, endsAt, ...ticket } = details;
    const response = await api
      .post('/api/v1/notifications/email')
      .set('X-Service-Key', secret)
      .send({ ...ticket, to: 'customer@example.test', ...(hasEnd ? { endsAt } : {}) })
      .expect(200);
    expect(response.body.data.status).toBe('sent');
    const mail = sendMail.mock.calls[0][0];
    expect(mail.text).not.toContain('Số tiền:');
    expect(mail.messageId).toContain(ticket.bookingId);
    expect(Buffer.isBuffer(mail.attachments[0].content)).toBe(true);
  });
  it.each([
    'email_verification',
    'password_reset',
    'payment_requested',
    'ticket_issued',
    'payment_expired',
    'booking_cancelled',
    'refund_requested',
    'refund_completed',
    'refund_attention',
  ])('renders and sends %s', async (type) => {
    const { api, sendMail } = fixture();
    const body = {
      ...base(),
      type,
      data: ['email_verification', 'password_reset'].includes(type)
        ? { link: 'http://localhost:5173/verify-email?token=secret' }
        : details,
    };
    const response = await api
      .post('/api/v1/notifications/email')
      .set('X-Service-Key', secret)
      .send(body)
      .expect(200);
    expect(response.body.data).toEqual({ eventId: body.eventId, status: 'accepted' });
    const mail = sendMail.mock.calls[0][0];
    expect(mail.messageId).toContain(body.eventId);
    if ('bookingCode' in body.data) expect(mail.subject).toContain(body.data.bookingCode);
    expect(mail.html).not.toContain('<script>');
    expect(mail.disableUrlAccess).toBe(true);
    if (type === 'ticket_issued') {
      expect(mail.attachments[0].filename).toBe('ve-qr.png');
      expect(Buffer.isBuffer(mail.attachments[0].content)).toBe(true);
    }
    if (type === 'payment_requested') {
      expect(mail.html).toContain('chưa phải vé');
      expect(mail.attachments[0].filename).toBe('thanh-toan.png');
    }
  });
  it('rejects missing and incorrect keys before sending', async () => {
    const { api, sendMail } = fixture();
    for (const key of ['', 'wrong'])
      await api.post('/api/v1/notifications/email').set('X-Service-Key', key).send({}).expect(401);
    expect(sendMail).not.toHaveBeenCalled();
  });
  it('rejects arbitrary HTML and unknown types', async () => {
    const { api } = fixture();
    for (const body of [
      { ...base(), type: 'arbitrary', data: {} },
      { ...base(), type: 'refund_requested', data: details, html: '<script>' },
    ])
      await api
        .post('/api/v1/notifications/email')
        .set('X-Service-Key', secret)
        .send(body)
        .expect(422);
  });
  it('rejects expired links without calling the provider', async () => {
    const { api, sendMail } = fixture();
    await api
      .post('/api/v1/notifications/email')
      .set('X-Service-Key', secret)
      .send({
        ...base(),
        expiresAt: '2001-01-01T00:00:00Z',
        type: 'email_verification',
        data: { link: 'http://localhost:5173/verify-email' },
      })
      .expect(410);
    expect(sendMail).not.toHaveBeenCalled();
  });
  it('rejects unapproved links', async () => {
    const { api, sendMail } = fixture();
    for (const type of ['email_verification', 'payment_requested'])
      await api
        .post('/api/v1/notifications/email')
        .set('X-Service-Key', secret)
        .send({
          ...base(),
          type,
          data:
            type === 'payment_requested'
              ? { ...details, bankUrl: 'https://evil.test/pay' }
              : { link: 'https://evil.test/reset' },
        })
        .expect(422);
    expect(sendMail).not.toHaveBeenCalled();
  });
  it('maps provider failure to a sanitized retryable error', async () => {
    const { api, sendMail } = fixture();
    sendMail.mockRejectedValue(Error('secret SMTP failure'));
    const r = await api
      .post('/api/v1/notifications/email')
      .set('X-Service-Key', secret)
      .send({ ...base(), type: 'refund_requested', data: details })
      .expect(503);
    expect(JSON.stringify(r.body)).not.toContain('secret SMTP');
  });
  it('requires a ticket credential and keeps refund-request wording pending', async () => {
    expect(
      notificationSchema.safeParse({
        ...base(),
        type: 'ticket_issued',
        data: { ...details, qrToken: undefined },
      }).success,
    ).toBe(false);
    const mail = await renderNotification(
      notificationSchema.parse({ ...base(), type: 'refund_requested', data: details }),
      'sender@example.test',
    );
    expect(mail.text).toContain('chưa được xác nhận');
  });
  it('sends composed MIME through Gmail HTTPS without SMTP', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ access_token: 'test-token', expires_in: 3600 }))
      .mockImplementation(async () => Response.json({ id: 'gmail-id' }));
    const sender = createEmailSender(
      {
        provider: 'gmail_api',
        smtp: { host: 'unused', port: 1025, secure: false, requireTLS: false },
        gmail: {
          user: 'sender@example.test',
          clientId: 'id',
          clientSecret: 'secret',
          refreshToken: 'refresh',
        },
      },
      fetcher,
    );
    for (let i = 0; i < 2; i++)
      expect(
        (
          await sender.sendMail({
            to: 'customer@example.test',
            from: 'sender@example.test',
            subject: 'Hello',
            text: 'Message',
          })
        ).accepted,
      ).toHaveLength(1);
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(String(fetcher.mock.calls[1][0])).toContain('gmail.googleapis.com');
    const body = JSON.parse(String(fetcher.mock.calls[1][1]?.body));
    expect(Buffer.from(body.raw, 'base64url').toString()).toContain('Subject: Hello');
  });
});

it('disabled provider never falsely reports an email as sent', async () => {
  const { api, sendMail } = fixture(false);
  const response = await api
    .post('/api/v1/notifications/email')
    .set('X-Service-Key', secret)
    .send({ ...base(), type: 'refund_requested', data: details })
    .expect(503);
  expect(response.body.error.code).toBe('EMAIL_NOT_CONFIGURED');
  expect(response.headers['retry-after']).toBe('60');
  expect(sendMail).not.toHaveBeenCalled();
});
