import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db } from '../../db.js';
import { config } from '../../config.js';
import { ApiError } from '../../http/errors.js';
import { ok, created, noContent } from '../../http/responses.js';
import { parse, str } from '../../http/validation.js';
import { issueAccess, newToken, newFamily, tokenHash, refreshCookie, authenticate, actor } from '../../middleware/auth.js';
import { operation } from '../shared/crud.router.js';
const login = z.object({ email: z.email().max(254), password: z.string().min(1).max(72) }).strict();
const register = login.extend({ password: z.string().min(8).max(72), fullName: str(100) }).strict();
const unauthorized = () => new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid credentials or inactive account.');
const tokenResponse = (id: string) => ({ accessToken: issueAccess(id), tokenType: 'Bearer', expiresIn: 900 });
export function createAuthRouter() {
    const r = Router();
    r.post('/auth/login', async (req, res) => { const b = parse(login, req.body); const a = await db('auth.accounts').where('email', b.email.toLowerCase()).first(); if (!a || a.locked_at || !a.email_verified_at || !await bcrypt.compare(b.password, a.password_hash))
        throw unauthorized(); const t = newToken(); await db('auth.refresh_tokens').insert({ user_id: a.user_id, family_id: newFamily(), token_hash: tokenHash(t), expires_at: new Date(Date.now() + 7 * 86400000) }); refreshCookie(res, t); res.setHeader('Cache-Control', 'no-store'); ok(res, tokenResponse(a.user_id)); });
    operation('/auth/login', 'post', login);
    r.post('/auth/register', async (req, res) => { const b = parse(register, req.body); const id = await db.transaction(async (trx) => { const [u] = await trx('core.users').insert({}).returning('id'); await trx('core.user_profiles').insert({ user_id: u.id, full_name: b.fullName }); await trx('auth.accounts').insert({ user_id: u.id, email: b.email.toLowerCase(), password_hash: await bcrypt.hash(b.password, 10) }); await trx('auth.user_roles').insert({ user_id: u.id, role: 'customer' }); return u.id; }); created(res, { id, email: b.email.toLowerCase(), emailVerificationPending: true }); });
    operation('/auth/register', 'post', register, undefined, 201);
    const getCookie = (header: string | undefined) => header?.split(';').map(s => s.trim()).find(s => s.startsWith('refreshToken='))?.slice(13);
    const checkOrigin = (origin: string | undefined) => { if (!origin || !config.corsOrigin.split(',').map(s => s.trim()).includes(origin))
        throw new ApiError(403, 'FORBIDDEN', 'Untrusted origin.'); };
    r.post('/auth/refresh', async (req, res) => { checkOrigin(req.header('Origin')); const old = getCookie(req.header('Cookie')); if (!old)
        throw unauthorized(); const t = newToken(); const result = await db.transaction(async (trx) => { const row = await trx('auth.refresh_tokens').where('token_hash', tokenHash(old)).first(); if (!row)
        return null; await trx('auth.accounts').where('user_id', row.user_id).forUpdate().first(); const fresh = await trx('auth.refresh_tokens').where('id', row.id).first(); if (fresh.used_at || fresh.revoked_at) {
        await trx('auth.refresh_tokens').where('family_id', fresh.family_id).update({ revoked_at: trx.fn.now() });
        return null;
    } const account = await trx('auth.accounts').where('user_id', row.user_id).first(); if (new Date(fresh.expires_at) <= new Date() || !account || account.locked_at || !account.email_verified_at)
        return null; await trx('auth.refresh_tokens').where('id', row.id).update({ used_at: trx.fn.now() }); await trx('auth.refresh_tokens').insert({ user_id: row.user_id, family_id: row.family_id, token_hash: tokenHash(t), expires_at: new Date(Date.now() + 7 * 86400000) }); return row.user_id as string; }); if (!result)
        throw unauthorized(); refreshCookie(res, t); res.setHeader('Cache-Control', 'no-store'); ok(res, tokenResponse(result)); });
    operation('/auth/refresh', 'post');
    r.post('/auth/logout', async (req, res) => { checkOrigin(req.header('Origin')); const old = getCookie(req.header('Cookie')); if (old) {
        const row = await db('auth.refresh_tokens').where('token_hash', tokenHash(old)).first();
        if (row)
            await db('auth.refresh_tokens').where('family_id', row.family_id).update({ revoked_at: db.fn.now() });
    } res.clearCookie('refreshToken', { path: '/api/v1/auth', httpOnly: true, secure: config.env === 'production', sameSite: 'strict' }); noContent(res); });
    operation('/auth/logout', 'post', undefined, undefined, 204);
    r.get('/auth/me', authenticate, (_req, res) => ok(res, actor(res)));
    operation('/auth/me', 'get', undefined, undefined, 200, true);
    return r;
}
