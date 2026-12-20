import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('keeps HTTP on the same-origin proxy while using a separate realtime endpoint', async () => {
  vi.stubEnv('VITE_CORE_API_URL', '/api/v1');
  vi.stubEnv('VITE_CORE_WS_URL', 'wss://core.example/api/v1/');
  vi.stubGlobal('window', { location: { href: 'https://cinema.example/booking' } });
  const fetcher = vi.fn().mockResolvedValue(Response.json({ success: true, data: [], meta: null }));
  vi.stubGlobal('fetch', fetcher);
  const { coreWebSocketUrl, apiClient } = await import('./apiClient');
  expect(coreWebSocketUrl('/showtimes/demo/seats/live')).toBe(
    'wss://core.example/api/v1/showtimes/demo/seats/live',
  );
  await apiClient('/movies');
  expect(fetcher.mock.calls[0][0]).toBe('/api/v1/movies');
});

it.each([
  ['http://localhost:3000/api/v1', 'ws://localhost:3000'],
  ['/api/v1', 'wss://cinema.example'],
])('defaults realtime to the API endpoint when no override is configured', async (api, origin) => {
  vi.stubEnv('VITE_CORE_API_URL', api);
  vi.stubEnv('VITE_CORE_WS_URL', '');
  vi.stubGlobal('window', { location: { href: 'https://cinema.example/booking' } });
  const { coreWebSocketUrl } = await import('./apiClient');
  expect(coreWebSocketUrl('/showtimes/demo/seats/live')).toBe(
    origin + '/api/v1/showtimes/demo/seats/live',
  );
});
