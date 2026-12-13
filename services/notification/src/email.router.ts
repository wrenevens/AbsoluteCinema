import { createHash, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import type { SendMailOptions } from 'nodemailer';
import { notificationSchema } from '../../shared/notification.schemas.js';
import { ApiError } from './http/errors.js';
import { renderNotification } from './templates.js';
import { renderTicketEmail, ticketSchema } from './ticket-email.js';

export interface EmailSender {
  sendMail(mail: SendMailOptions): Promise<{ accepted?: unknown[]; messageId?: string }>;
}
export interface EmailOptions {
  from: string;
  key?: string;
  linkOrigins: string[];
  paymentOrigins: string[];
  now?: () => number;
  deliveryConfigured?: boolean;
}
const digest = (s: string) => createHash('sha256').update(s).digest();
export function createEmailRouter(sender: EmailSender, options: EmailOptions) {
  const router = Router();
  router.post('/notifications/email', async (req, res) => {
    const supplied = req.get('X-Service-Key');
    if (!options.key) throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'Email is not configured.');
    if (!supplied || !timingSafeEqual(digest(supplied), digest(options.key)))
      throw new ApiError(401, 'UNAUTHORIZED', 'Service authentication required.');
    const legacy = req.body?.type === undefined;
    let body: unknown = req.body;
    let renderLegacy: (() => Promise<SendMailOptions>) | undefined;
    // Retain the original ticket-only contract during the Core rollout.
    if (req.body && req.body.type === undefined) {
      const old = ticketSchema.safeParse(req.body);
      if (old.success) {
        const { to, ...data } = old.data;
        const endsAt = data.endsAt ?? new Date(Date.parse(data.startsAt) + 86400000).toISOString();
        renderLegacy = () => renderTicketEmail(old.data, options.from);
        body = {
          type: 'ticket_issued',
          eventId: data.bookingId,
          to,
          expiresAt: endsAt,
          data: { ...data, endsAt, amount: 0, currency: 'VND' },
        };
      }
    }
    const parsed = notificationSchema.safeParse(body);
    if (!parsed.success) throw new ApiError(422, 'VALIDATION_ERROR', 'Invalid notification.');
    const input = parsed.data;
    if (Date.parse(input.expiresAt) <= (options.now ?? Date.now)())
      throw new ApiError(410, 'NOTIFICATION_EXPIRED', 'Notification expired.');
    const link = 'link' in input.data ? input.data.link : input.data.bankUrl;
    if (link) {
      const url = new URL(link);
      const allowed = 'link' in input.data ? options.linkOrigins : options.paymentOrigins;
      if (
        url.username ||
        url.password ||
        !['http:', 'https:'].includes(url.protocol) ||
        !allowed.includes(url.origin)
      )
        throw new ApiError(422, 'VALIDATION_ERROR', 'Unapproved link origin.');
    }
    if (options.deliveryConfigured === false) {
      res.set('Retry-After', '60');
      throw new ApiError(
        503,
        'EMAIL_NOT_CONFIGURED',
        'Email delivery awaits provider configuration.',
      );
    }
    try {
      const result = await sender.sendMail(
        renderLegacy ? await renderLegacy() : await renderNotification(input, options.from),
      );
      if (result.accepted?.length !== 1) throw Error('Rejected');
    } catch {
      throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'Email provider did not confirm acceptance.');
    }
    res.json({
      success: true,
      data: { eventId: input.eventId, status: legacy ? 'sent' : 'accepted' },
      meta: null,
    });
  });
  return router;
}
