import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../src/http/errors.js';
import type { UserRepository } from '../src/modules/users/user.repository.js';
import { createUsersRouter } from '../src/modules/users/user.router.js';
import { ADMIN_AUTH, authenticate, bearer, CINEMA_A, defaultAuthHeader } from './helpers/auth.js';

const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const USER_ID = '00000000-0000-4000-8000-000000000004';

const sampleUser = {
  id: USER_ID,
  email: 'customer@cinema.local',
  emailVerified: true,
  locked: false,
  role: 'customer' as const,
  cinemaId: null,
  fullName: 'Demo Customer',
  createdAt: '2026-12-01T00:00:00.000Z',
};

function makeRepo(overrides: Partial<UserRepository> = {}): UserRepository {
  return {
    list: vi.fn().mockResolvedValue({ items: [sampleUser], totalItems: 1 }),
    findById: vi.fn().mockResolvedValue(sampleUser),
    setRole: vi.fn().mockResolvedValue({ ...sampleUser, role: 'manager', cinemaId: CINEMA_A }),
    lock: vi.fn().mockResolvedValue({ ...sampleUser, locked: true }),
    unlock: vi.fn().mockResolvedValue(sampleUser),
    ...overrides,
  };
}

function makeApp(repo: UserRepository, auth: string | null = ADMIN_AUTH) {
  const app = express();
  app.use(express.json());
  app.use(defaultAuthHeader(auth));
  app.use((_req, res, next) => {
    res.locals.requestId = 'req-test';
    next();
  });
  app.use('/api/v1', createUsersRouter(repo, authenticate));
  app.use(errorHandler);
  return app;
}

describe('GET /api/v1/users', () => {
  it('lists users for admins', async () => {
    const repo = makeRepo();
    const res = await request(makeApp(repo)).get('/api/v1/users?role=customer&search=cinema');

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.data).toEqual([sampleUser]);
    expect(res.body.meta.pagination.totalItems).toBe(1);
    expect(repo.list).toHaveBeenCalledWith(
      expect.objectContaining({ role: 'customer', search: 'cinema', page: 1, limit: 20 }),
    );
  });

  it('rejects managers with 403', async () => {
    const res = await request(makeApp(makeRepo(), await bearer('manager'))).get('/api/v1/users');
    expect(res.status).toBe(403);
  });

  it('rejects anonymous requests with 401', async () => {
    const res = await request(makeApp(makeRepo(), null)).get('/api/v1/users');
    expect(res.status).toBe(401);
  });
});

describe('PUT /api/v1/users/:userId/role', () => {
  it('assigns a cinema-scoped role', async () => {
    const repo = makeRepo();
    const res = await request(makeApp(repo))
      .put(`/api/v1/users/${USER_ID}/role`)
      .send({ role: 'manager', cinemaId: CINEMA_A });

    expect(res.status).toBe(200);
    expect(res.body.data.role).toBe('manager');
    expect(repo.setRole).toHaveBeenCalledWith(USER_ID, 'manager', CINEMA_A);
  });

  it('requires a cinema for staff and managers', async () => {
    const res = await request(makeApp(makeRepo()))
      .put(`/api/v1/users/${USER_ID}/role`)
      .send({ role: 'staff' });

    expect(res.status).toBe(422);
    expect(res.body.error.details[0].field).toBe('cinemaId');
  });

  it('forbids a cinema for customers and admins', async () => {
    const res = await request(makeApp(makeRepo()))
      .put(`/api/v1/users/${USER_ID}/role`)
      .send({ role: 'admin', cinemaId: CINEMA_A });
    expect(res.status).toBe(422);
  });

  it('maps an unknown cinema to 422', async () => {
    const repo = makeRepo({
      setRole: vi.fn().mockRejectedValue(Object.assign(new Error('fk'), { code: '23503' })),
    });
    const res = await request(makeApp(repo))
      .put(`/api/v1/users/${USER_ID}/role`)
      .send({ role: 'manager', cinemaId: CINEMA_A });
    expect(res.status).toBe(422);
  });

  it('returns 404 for an unknown user', async () => {
    const repo = makeRepo({ setRole: vi.fn().mockResolvedValue(null) });
    const res = await request(makeApp(repo))
      .put(`/api/v1/users/${USER_ID}/role`)
      .send({ role: 'customer' });
    expect(res.status).toBe(404);
  });

  it('prevents admins from changing their own role', async () => {
    const repo = makeRepo();
    const res = await request(makeApp(repo))
      .put(`/api/v1/users/${ADMIN_ID}/role`)
      .send({ role: 'customer' });

    expect(res.status).toBe(403);
    expect(repo.setRole).not.toHaveBeenCalled();
  });
});

describe('GET /api/v1/users/:userId', () => {
  it('returns the administrative profile with a no-store response', async () => {
    const repo = makeRepo();
    const response = await request(makeApp(repo))
      .get(`/api/v1/users/${USER_ID}`)
      .expect('Cache-Control', 'no-store')
      .expect(200);
    expect(response.body.data).toEqual(sampleUser);
    expect(repo.findById).toHaveBeenCalledWith(USER_ID);
  });

  it('returns 404 when the requested account does not exist', async () => {
    const repo = makeRepo({ findById: vi.fn().mockResolvedValue(null) });
    await request(makeApp(repo)).get(`/api/v1/users/${USER_ID}`).expect(404);
  });
});

describe('account locking', () => {
  it('locks an account', async () => {
    const repo = makeRepo();
    const res = await request(makeApp(repo)).post(`/api/v1/users/${USER_ID}/lock`);

    expect(res.status).toBe(200);
    expect(res.body.data.locked).toBe(true);
    expect(repo.lock).toHaveBeenCalledWith(USER_ID);
  });

  it('unlocks an account', async () => {
    const res = await request(makeApp(makeRepo())).post(`/api/v1/users/${USER_ID}/unlock`);
    expect(res.status).toBe(200);
    expect(res.body.data.locked).toBe(false);
  });

  it('rejects unlock requests by a manager before calling the repository', async () => {
    const repo = makeRepo();
    await request(makeApp(repo, await bearer('manager')))
      .post(`/api/v1/users/${USER_ID}/unlock`)
      .expect(403);
    expect(repo.unlock).not.toHaveBeenCalled();
  });

  it('prevents admins from locking themselves', async () => {
    const res = await request(makeApp(makeRepo())).post(`/api/v1/users/${ADMIN_ID}/lock`);
    expect(res.status).toBe(403);
  });

  it('rejects an invalid user id with 400', async () => {
    const res = await request(makeApp(makeRepo())).post('/api/v1/users/123/lock');
    expect(res.status).toBe(400);
  });
});
