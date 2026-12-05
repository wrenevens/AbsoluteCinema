import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../src/http/errors.js';
import type { ComboRepository } from '../src/modules/combos/combo.repository.js';
import { createCombosRouter } from '../src/modules/combos/combo.router.js';
import { ADMIN_AUTH, authenticate, bearer } from './helpers/auth.js';

const sample = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Popcorn',
  price: 59000,
  description: null,
  imageUrl: null,
  createdAt: '2026-12-05T00:00:00.000Z',
};

function setup(overrides: Partial<ComboRepository> = {}) {
  const repo = {
    list: vi.fn().mockResolvedValue({ items: [sample], totalItems: 1 }),
    create: vi.fn().mockResolvedValue(sample),
    update: vi.fn().mockResolvedValue({ ...sample, price: 65000 }),
    archive: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
  const app = express();
  app.use(express.json());
  app.use('/api/v1', createCombosRouter(repo, authenticate));
  app.use(errorHandler);
  return { api: request(app), repo };
}

const collection = '/api/v1/combos';
const resource = collection + '/' + sample.id;

describe('Combo routes', () => {
  it('lists combos publicly with pagination and allowlisted sorting', async () => {
    const { api, repo } = setup();
    const res = await api.get(collection + '?search=Pop&sortBy=price&limit=1').expect(200);
    expect(res.body.data).toEqual([sample]);
    expect(res.body.meta.pagination).toEqual({ page: 1, limit: 1, totalItems: 1, totalPages: 1 });
    expect(repo.list).toHaveBeenCalledWith(
      expect.objectContaining({ search: 'Pop', sortBy: 'price' }),
    );
  });
  it('rejects invalid query input', async () => {
    const { api, repo } = setup();
    await api.get(collection + '?sortBy=unknown').expect(400);
    expect(repo.list).not.toHaveBeenCalled();
  });
  it('creates a combo as admin', async () => {
    const { api } = setup();
    const res = await api
      .post(collection)
      .set('Authorization', ADMIN_AUTH)
      .send({ name: sample.name, price: sample.price })
      .expect(201);
    expect(res.body.data).toEqual(sample);
  });
  it('rejects invalid prices and protects writes', async () => {
    const { api, repo } = setup();
    await api
      .post(collection)
      .set('Authorization', ADMIN_AUTH)
      .send({ name: sample.name, price: -1 })
      .expect(422);
    await api
      .post(collection)
      .set('Authorization', await bearer('customer'))
      .send({ name: sample.name, price: sample.price })
      .expect(403);
    await api.delete(resource).expect(401);
    expect(repo.create).not.toHaveBeenCalled();
    expect(repo.archive).not.toHaveBeenCalled();
  });
  it('updates only provided fields', async () => {
    const { api, repo } = setup();
    const res = await api
      .patch(resource)
      .set('Authorization', ADMIN_AUTH)
      .send({ price: 65000, imageUrl: null })
      .expect(200);
    expect(res.body.data.price).toBe(65000);
    expect(repo.update).toHaveBeenCalledWith(sample.id, { price: 65000, imageUrl: null });
  });
  it('rejects an empty patch and returns 404 for a missing combo', async () => {
    const { api } = setup({ update: vi.fn().mockResolvedValue(null) });
    await api.patch(resource).set('Authorization', ADMIN_AUTH).send({}).expect(422);
    await api.patch(resource).set('Authorization', ADMIN_AUTH).send({ price: 65000 }).expect(404);
  });
  it('archives a combo as admin', async () => {
    const { api, repo } = setup();
    await api.delete(resource).set('Authorization', ADMIN_AUTH).expect(204);
    expect(repo.archive).toHaveBeenCalledWith(sample.id);
  });
  it('returns 404 for an already archived or missing combo', async () => {
    const { api } = setup({ archive: vi.fn().mockResolvedValue(false) });
    await api.delete(resource).set('Authorization', ADMIN_AUTH).expect(404);
  });
});
