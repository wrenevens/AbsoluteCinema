import { createHash, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import type { SendMailOptions, Transporter } from 'nodemailer';
import QRCode from 'qrcode';
import { z } from 'zod';
import { buildCheckInCode } from '../../shared/check-in-code.js';
import { formatTicketQr } from '../../shared/ticket-format.js';
import { ApiError } from './http/errors.js';

const ticketSchema = z
  .strictObject({
    bookingId: z.uuid(),
    showtimeId: z.uuid().optional(),
    to: z.email().max(254),
    bookingCode: z.string().regex(/^[0-9A-HJKMNP-TV-Z]{10}$/),
    movieTitle: z.string().min(1).max(300),
    cinemaName: z.string().min(1).max(300),
    auditoriumName: z.string().min(1).max(300),
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime().optional(),
    seats: z
      .array(
        z.strictObject({
          rowNo: z.number().int().positive(),
          colNo: z.number().int().positive(),
        }),
      )
      .min(1)
      .max(8),
    qrToken: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .refine(({ startsAt, endsAt }) => !endsAt || Date.parse(endsAt) > Date.parse(startsAt), {
    path: ['endsAt'],
  });

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'full',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});
const escapes: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => escapes[char]);
const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest();

async function message(data: z.infer<typeof ticketSchema>, from: string): Promise<SendMailOptions> {
  const when = dateFormat.format(new Date(data.startsAt));
  const seats = data.seats.map(({ rowNo, colNo }) => `Hàng ${rowNo}, ghế ${colNo}`).join(' · ');
  const credential = data.showtimeId
    ? buildCheckInCode(data.showtimeId, data.qrToken)
    : data.qrToken;
  const qrText = formatTicketQr(data, credential);
  const qr = await QRCode.toBuffer(qrText, { type: 'png', width: 280, margin: 4 });
  const lines = [
    'Vé điện tử Absolute Cinema',
    `Mã đặt vé: ${data.bookingCode}`,
    `Phim: ${data.movieTitle}`,
    `Rạp: ${data.cinemaName} · Phòng: ${data.auditoriumName}`,
    `Suất chiếu: ${when}`,
    `Ghế: ${seats}`,
    'Vui lòng xuất trình mã QR khi vào rạp.',
  ];
  return {
    from,
    to: data.to,
    subject: `Vé Absolute Cinema · ${data.bookingCode}`,
    messageId: `<ticket.${data.bookingId}@absolute-cinema.local>`,
    text: lines.join('\n'),
    html:
      lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('') +
      '<img src="cid:cinema-ticket-qr" alt="Mã QR soát vé" width="280" height="280">',
    attachments: [
      {
        filename: 've-qr.png',
        content: qr,
        contentType: 'image/png',
        cid: 'cinema-ticket-qr',
      },
    ],
  };
}

export function createTicketEmailRouter(
  transport: Pick<Transporter, 'sendMail'>,
  from: string,
  key?: string,
) {
  const router = Router();
  const expected = key ? digest(key) : undefined;
  router.post('/notifications/email', async (req, res) => {
    if (!expected) throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'Ticket email is unavailable.');
    const supplied = req.header('X-Service-Key');
    if (!supplied || !timingSafeEqual(digest(supplied), expected)) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Service authentication required.');
    }
    const parsed = ticketSchema.safeParse(req.body);
    if (!parsed.success) throw new ApiError(422, 'VALIDATION_ERROR', 'Invalid ticket details.');
    try {
      const mail = await message(parsed.data, from);
      const result = await transport.sendMail(mail);
      if (result.accepted?.length !== 1) throw new Error('Recipient was rejected.');
    } catch {
      throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'The email could not be sent.');
    }
    res.status(200).json({ success: true, data: { status: 'sent' }, meta: null });
  });
  return router;
}
