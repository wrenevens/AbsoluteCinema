import { PassThrough } from 'node:stream';
import { v2 as cloudinary } from 'cloudinary';
import express from 'express';
import sharp from 'sharp';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

const comboPng = await sharp({
  create: { width: 4, height: 4, channels: 3, background: '#004488' },
})
  .png()
  .toBuffer();
const imageUrl = 'https://res.cloudinary.com/test/image/upload/combo.webp';

describe('Combo image upload', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  function mockUpload() {
    vi.stubEnv('CLOUDINARY_URL', 'cloudinary://test:secret@test');
    const upload = vi
      .spyOn(cloudinary.uploader, 'upload_stream')
      .mockImplementation((...args: Parameters<typeof cloudinary.uploader.upload_stream>) => {
        const stream = new PassThrough();
        stream.on('data', () => {});
        stream.on('end', () => args[1]?.(undefined, { secure_url: imageUrl } as never));
        return stream;
      });
    const destroy = vi.spyOn(cloudinary.uploader, 'destroy').mockResolvedValue({ result: 'ok' });
    return { upload, destroy };
  }

  it('creates a combo with the uploaded image instead of the submitted URL', async () => {
    const { api, repo } = setup();
    const { upload } = mockUpload();
    await api
      .post(collection)
      .set('Authorization', ADMIN_AUTH)
      .field(
        'combo',
        JSON.stringify({
          name: sample.name,
          price: sample.price,
          imageUrl: 'https://example.com/old.jpg',
        }),
      )
      .attach('image', comboPng, 'combo.png')
      .expect(201);
    expect(upload).toHaveBeenCalledWith(
      expect.objectContaining({
        public_id: expect.stringMatching(/^absolute-cinema\/combo-images\//),
      }),
      expect.any(Function),
    );
    expect(repo.create).toHaveBeenCalledExactlyOnceWith({
      name: sample.name,
      price: sample.price,
      imageUrl,
    });
  });

  it('supports a multipart patch that changes only the image', async () => {
    const { api, repo } = setup();
    mockUpload();
    await api
      .patch(resource)
      .set('Authorization', ADMIN_AUTH)
      .field('combo', '{}')
      .attach('image', comboPng, 'combo.png')
      .expect(200);
    expect(repo.update).toHaveBeenCalledExactlyOnceWith(sample.id, { imageUrl });
  });

  it('checks authorization before processing the file and rejects invalid images', async () => {
    const { api, repo } = setup();
    const { upload } = mockUpload();
    await api
      .patch(resource)
      .set('Authorization', await bearer('customer'))
      .field('combo', '{}')
      .attach('image', comboPng, 'combo.png')
      .expect(403);
    const response = await api
      .patch(resource)
      .set('Authorization', ADMIN_AUTH)
      .field('combo', '{}')
      .attach('image', Buffer.from('invalid PNG'), 'combo.png')
      .expect(422);
    expect(response.body.error.code).toBe('INVALID_IMAGE');
    expect(upload).not.toHaveBeenCalled();
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('cleans up the uploaded image when the combo no longer exists', async () => {
    const { api } = setup({ update: vi.fn().mockResolvedValue(null) });
    const { upload, destroy } = mockUpload();
    await api
      .patch(resource)
      .set('Authorization', ADMIN_AUTH)
      .field('combo', '{}')
      .attach('image', comboPng, 'combo.png')
      .expect(404);
    expect(destroy).toHaveBeenCalledExactlyOnceWith(
      (upload.mock.calls[0][0] as { public_id: string }).public_id,
      expect.any(Object),
    );
  });
});
