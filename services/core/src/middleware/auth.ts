import { createHmac, timingSafeEqual, randomBytes, createHash, randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db.js';
import { ApiError } from '../http/errors.js';
import { uuid, parse } from '../http/validation.js';
import { config } from '../config.js';
export type Actor = {
    id: string;
    role: string;
    cinemaId: string | null;
};
export const actor = (res: Response) => res.locals.actor as Actor;
const secret = () => { const s = process.env.JWT_ACCESS_SECRET ?? ''; if (Buffer.byteLength(s) < 32)
    throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'JWT key not configured.'); return s; };
const issuer = () => process.env.JWT_ISSUER ?? 'cinema-core';
const audience = () => process.env.JWT_AUDIENCE ?? 'cinema-client';
const enc = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
const sign = (s: string) => createHmac('sha256', secret()).update(s).digest();
export function issueAccess(id: string) { const now = Math.floor(Date.now() / 1000); const data = enc({ alg: 'HS256', typ: 'JWT' }) + '.' + enc({ sub: id, iss: issuer(), aud: audience(), iat: now, exp: now + 900 }); return data + '.' + sign(data).toString('base64url'); }
export function readAccess(token: string) { try {
    const [h, b, s, ...rest] = token.split('.');
    if (!h || !b || !s || rest.length)
        throw Error();
    const header = JSON.parse(Buffer.from(h, 'base64url').toString());
    const claim = JSON.parse(Buffer.from(b, 'base64url').toString());
    const actual = Buffer.from(s, 'base64url');
    const expected = sign(h + '.' + b);
    if (header.alg !== 'HS256' || actual.length !== expected.length || !timingSafeEqual(actual, expected) || claim.iss !== issuer() || claim.aud !== audience() || !Number.isInteger(claim.exp) || claim.exp <= Date.now() / 1000 || !uuid.safeParse(claim.sub).success)
        throw Error();
    return String(claim.sub);
}
catch {
    throw new ApiError(401, 'UNAUTHORIZED', 'Invalid or expired access token.');
} }
export async function authenticate(req: Request, res: Response, next: NextFunction) { try {
    const h = req.header('Authorization');
    if (!h?.startsWith('Bearer '))
        throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required.');
    const id = readAccess(h.slice(7));
    const a = await db('auth.accounts as a').join('auth.user_roles as r', 'r.user_id', 'a.user_id').where('a.user_id', id).whereNull('a.locked_at').select('r.role', 'r.cinema_id', 'a.email_verified_at').first();
    if (!a || !a.email_verified_at)
        throw new ApiError(401, 'UNAUTHORIZED', 'Account unavailable.');
    res.locals.actor = { id, role: a.role, cinemaId: a.cinema_id };
    res.setHeader('Cache-Control', 'no-store');
    next();
}
catch (e) {
    next(e);
} }
export function authorize(...permissions: string[]) { return (_req: Request, res: Response, next: NextFunction) => { const a = actor(res); if (a?.role === 'admin' || (a?.role === 'manager' && permissions.some(p => ['venues:write', 'showtimes:write', 'reports:read', 'bookings:read'].includes(p))) || (a?.role === 'staff' && permissions.includes('bookings:read')))
    return next(); next(new ApiError(403, 'FORBIDDEN', 'Permission denied.')); }; }
export function scopeToCinema(paramName = 'cinemaId') { return async (req: Request, res: Response, next: NextFunction) => { try {
    const a = actor(res);
    if (a.role === 'admin')
        return next();
    let id = req.params[paramName];
    if (req.params.auditoriumId)
        id = (await db('core.auditoriums').where('id', parse(uuid, req.params.auditoriumId, 400)).first('cinema_id'))?.cinema_id;
    if (req.params.seatId)
        id = (await db('core.seats as s').join('core.auditoriums as a', 'a.id', 's.auditorium_id').where('s.id', parse(uuid, req.params.seatId, 400)).first('a.cinema_id'))?.cinema_id;
    if (req.params.showtimeId)
        id = (await db('core.showtimes').where('id', parse(uuid, req.params.showtimeId, 400)).first('cinema_id'))?.cinema_id;
    if (!id || id !== a.cinemaId)
        throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Resource not found.');
    next();
}
catch (e) {
    next(e);
} }; }
export function verifyResourceOwnership(resolveOwner: (req: Request) => string | null) { return (req: Request, res: Response, next: NextFunction) => { if (actor(res).role === 'admin' || resolveOwner(req) === actor(res).id)
    return next(); next(new ApiError(404, 'RESOURCE_NOT_FOUND', 'Resource not found.')); }; }
export const tokenHash = (s: string) => createHash('sha256').update(s).digest('hex');
export const newToken = () => randomBytes(32).toString('hex');
export const refreshCookie = (res: Response, t: string) => res.cookie('refreshToken', t, { httpOnly: true, secure: config.env === 'production', sameSite: 'strict', path: '/api/v1/auth', maxAge: 7 * 86400000 });
export const newFamily = () => randomUUID();
