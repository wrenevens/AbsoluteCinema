import { afterEach, expect, it, vi } from 'vitest';
import { imageWriteBody } from '@/admin/lib/image-upload';
import { createHttpAdminApi } from './http';
import { request } from './http-client';

vi.mock('@/features/auth/session', () => ({
  withAccessToken: (send: (token: string) => Promise<unknown>) => send('admin-token'),
}));

afterEach(() => vi.unstubAllGlobals());

function mockSave() {
  const fetch = vi.fn().mockResolvedValue(Response.json({ success: true, data: {}, meta: null }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

it('sends a poster with the movie fields and lets the browser set the multipart boundary', async () => {
  const fetch = mockSave();
  const posterFile = new File(['poster'], 'poster.png', { type: 'image/png' });
  await createHttpAdminApi().movies.update('id', {
    posterFile,
    image: 'https://example.com/old.png',
    genreIds: ['comedy'],
    score: 8,
  });

  const [, { body, headers }] = fetch.mock.calls[0];
  expect(headers.get('Authorization')).toBe('Bearer admin-token');
  expect(headers.has('Content-Type')).toBe(false);
  expect(body.get('poster')).toBe(posterFile);
  expect(JSON.parse(body.get('movie'))).toEqual({ genreIds: ['comedy'], score: 8 });
});

it('sends the combo JSON and image under the fields expected by Core', async () => {
  const fetch = mockSave();
  const file = new File(['combo'], 'combo.png', { type: 'image/png' });
  const combo = { name: 'Combo', price: 50000 };
  await request('/combos', { method: 'POST', body: imageWriteBody(combo, file, 'combo', 'image') });

  const [, { body, headers }] = fetch.mock.calls[0];
  expect(headers.has('Content-Type')).toBe(false);
  expect(body.get('image')).toBe(file);
  expect(JSON.parse(body.get('combo'))).toEqual(combo);
});

it('still sends JSON when saving a poster URL without a file', async () => {
  const fetch = mockSave();
  const image = 'https://example.com/poster.png';
  await createHttpAdminApi().movies.update('id', { image });
  const [, { body, headers }] = fetch.mock.calls[0];
  expect(headers.get('Content-Type')).toBe('application/json');
  expect(JSON.parse(body)).toEqual({ posterUrl: image });
});
