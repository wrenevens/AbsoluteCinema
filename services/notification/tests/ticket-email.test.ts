import express from 'express';
import type { SendMailOptions } from 'nodemailer';
import QRCode from 'qrcode';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { parseCheckInCode } from '../../shared/check-in-code.js';
import { errorHandler } from '../src/http/errors.js';
import { createTicketEmailRouter } from '../src/ticket-email.js';

const key = 'test-notification-key';
const payload = {
  bookingId: 'a66f256a-4b16-4c4e-bdb7-3ff53a5a9339',
  showtimeId: '12a18bb7-fde7-4437-a8d9-687166220a43',
  to: 'guest@example.com',
  bookingCode: '1234567890',
  movieTitle: '<Movie>',
  cinemaName: 'Central',
  auditoriumName: 'Room 1',
  startsAt: '2041-06-04T12:00:00.000Z',
  endsAt: '2041-06-04T14:00:00.000Z',
  seats: [{ rowNo: 1, colNo: 2 }],
  qrToken: 'a'.repeat(64),
};

function setup() {
  const sendMail = vi
    .fn<(mail: SendMailOptions) => Promise<{ accepted: string[] }>>()
    .mockResolvedValue({ accepted: [payload.to] });
  const app = express();
  app.use(express.json());
  app.use('/api/v1', createTicketEmailRouter({ sendMail }, 'no-reply@cinema.local', key));
  app.use(errorHandler);
  return { api: request(app), sendMail };
}

const endpoint = '/api/v1/notifications/email';
describe('Ticket email', () => {
  it('sends a Vietnamese message with escaped HTML and an inline PNG QR', async () => {
    using encodeQr = vi.spyOn(QRCode, 'toBuffer');
    const { api, sendMail } = setup();
    const response = await api.post(endpoint).set('X-Service-Key', key).send(payload).expect(200);
    expect(response.body.data.status).toBe('sent');
    const [mail] = sendMail.mock.calls[0];
    expect(mail.html).toContain('&lt;Movie&gt;');
    expect(mail.text).toContain('Hàng 1, ghế 2');
    expect(mail.messageId).toContain(payload.bookingId);
    expect(mail.attachments?.[0]?.cid).toBe('cinema-ticket-qr');
    expect((mail.attachments?.[0]?.content as Buffer).subarray(0, 8).toString('hex')).toBe(
      '89504e470d0a1a0a',
    );
    const qrText = encodeQr.mock.calls[0][0] as string;
    expect(qrText).toContain('1234567890 | 19:00–21:00 04/06/2041 | A2 | Central | Room 1 | AC1:');
    expect(parseCheckInCode(qrText, '')).toEqual({
      showtimeId: payload.showtimeId,
      qrToken: payload.qrToken,
    });
  });

  it('still sends a legacy QR for callers that omit the showtime ID and end time', async () => {
    using encodeQr = vi.spyOn(QRCode, 'toBuffer');
    const { api } = setup();
    await api
      .post(endpoint)
      .set('X-Service-Key', key)
      .send({ ...payload, showtimeId: undefined, endsAt: undefined })
      .expect(200);
    expect(encodeQr.mock.calls[0][0]).toBe(
      `1234567890 | 19:00 04/06/2041 | A2 | Central | Room 1 | ${payload.qrToken}`,
    );
  });

  it('rejects unauthenticated and malformed requests before sending', async () => {
    const { api, sendMail } = setup();
    await api.post(endpoint).send(payload).expect(401);
    await api.post(endpoint).set('X-Service-Key', 'invalid').send(payload).expect(401);
    await api
      .post(endpoint)
      .set('X-Service-Key', key)
      .send({ ...payload, qrToken: 'invalid' })
      .expect(422);
    await api
      .post(endpoint)
      .set('X-Service-Key', key)
      .send({ ...payload, endsAt: payload.startsAt })
      .expect(422);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('returns a retryable error when SMTP fails without disclosing the cause', async () => {
    const { api, sendMail } = setup();
    sendMail.mockRejectedValue(new Error('private infrastructure detail'));
    const response = await api.post(endpoint).set('X-Service-Key', key).send(payload).expect(503);
    expect(response.body.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(response.text).not.toContain('private infrastructure');
  });
});
