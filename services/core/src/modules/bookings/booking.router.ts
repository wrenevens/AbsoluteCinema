import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import { ApiError } from '../../http/errors.js';
import { createRateLimiter } from '../../http/rate-limit.js';
import { created, noContent, ok } from '../../http/responses.js';
import { parseOrThrow } from '../../http/validation.js';
import { hashToken } from '../auth/auth.crypto.js';
import {
  checkoutSchema,
  holdSchema,
  identifier,
  lookupSchema,
  ownerLookupSchema,
  sessionSchema,
} from './booking.schemas.js';
import type { BookingService } from './booking.service.js';

function session(req: Request) {
  return hashToken(parseOrThrow(sessionSchema, req.header('X-Booking-Session'), 400));
}

function owner(req: Request, requireSession = true) {
  return {
    userId: req.user?.id ?? null,
    sessionHash: requireSession || !req.user ? session(req) : '',
  };
}

const pageQuery = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export function createBookingsRouter(service: BookingService, authenticate: RequestHandler) {
  const router = Router();
  const optionalAuth: RequestHandler = (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.header('Authorization') !== undefined) return authenticate(req, res, next);
    next();
  };
  const holdsLimit = createRateLimiter({ windowMs: 60_000, limit: 24 });
  const lookupLimit = createRateLimiter({ windowMs: 60_000, limit: 10 });
  const checkoutLimit = createRateLimiter({ windowMs: 60_000, limit: 20 });

  router.put('/showtimes/:showtimeId/hold', optionalAuth, holdsLimit, async (req, res) => {
    const id = parseOrThrow(identifier, req.params.showtimeId, 400);
    const { seatIds } = parseOrThrow(holdSchema, req.body, 422);
    ok(res, await service.hold(id, owner(req), seatIds));
  });
  router.delete('/showtimes/:showtimeId/hold', optionalAuth, holdsLimit, async (req, res) => {
    await service.release(parseOrThrow(identifier, req.params.showtimeId, 400), owner(req));
    noContent(res);
  });

  router.post('/bookings', optionalAuth, checkoutLimit, async (req, res) => {
    const input = parseOrThrow(checkoutSchema, req.body, 422);
    const key = parseOrThrow(identifier, req.header('Idempotency-Key'), 400);
    const result = await service.checkout(owner(req), input, key);
    if (result.replay) ok(res, result.data);
    else created(res, result.data, '/api/v1/bookings/' + result.data.bookingId);
  });
  router.post('/bookings/lookup', optionalAuth, lookupLimit, async (req, res) => {
    const body = parseOrThrow(z.union([ownerLookupSchema, lookupSchema]), req.body, 422);
    if ('bookingCode' in body) {
      if (!req.user) throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required.');
      ok(res, await service.lookupOwned(body.bookingCode, req.user.id));
      return;
    }
    ok(res, await service.lookup(body.code, body.contactEmail));
  });
  router.post('/bookings/lookup/cancel', lookupLimit, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const proof = parseOrThrow(lookupSchema, req.body, 422);
    const booking = await service.cancel(null, proof);
    const { bookingId: _id, ...summary } = booking;
    ok(res, summary);
  });
  router.post('/bookings/:bookingId/payment', optionalAuth, checkoutLimit, async (req, res) => {
    ok(
      res,
      await service.pay(parseOrThrow(identifier, req.params.bookingId, 400), owner(req, false)),
    );
  });
  router.get('/bookings/:bookingId', optionalAuth, async (req, res) => {
    ok(
      res,
      await service.get(parseOrThrow(identifier, req.params.bookingId, 400), owner(req, false)),
    );
  });
  router.post('/bookings/:bookingId/cancel', optionalAuth, checkoutLimit, async (req, res) => {
    if (req.body !== undefined && Object.keys(req.body ?? {}).length) {
      throw new ApiError(422, 'VALIDATION_ERROR', 'No body is expected.');
    }
    const id = parseOrThrow(identifier, req.params.bookingId, 400);
    const proof = owner(req, false);
    await service.cancel(id, proof);
    ok(res, await service.get(id, proof));
  });
  router.get('/me/bookings', authenticate, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const { page, limit } = parseOrThrow(pageQuery, req.query, 400);
    const { data, totalItems } = await service.history(req.user!.id, page, limit);
    ok(res, data, {
      pagination: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) },
    });
  });
  return router;
}
