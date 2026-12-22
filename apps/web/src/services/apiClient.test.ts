import { afterEach, expect, it, vi } from 'vitest';
import { apiClient, apiPage, isResourceNotFound } from './apiClient';

function respond(response: Response) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
}

afterEach(() => vi.unstubAllGlobals());

it.each([
  { success: true, meta: null },
  { success: true, data: [] },
  { success: false, error: { code: 'INTERNAL_ERROR' }, meta: null },
])('rejects a malformed success envelope %j', async (body) => {
  respond(Response.json(body));
  await expect(apiClient('/movies')).rejects.toMatchObject({
    status: 200,
    code: 'INVALID_API_RESPONSE',
  });
});

it('preserves a successful response without content', async () => {
  respond(new Response(null, { status: 204 }));
  await expect(apiClient('/auth/logout', { method: 'POST' })).resolves.toBeUndefined();
});

it('requires pagination for collection requests and accepts empty pages', async () => {
  respond(Response.json({ success: true, data: [], meta: null }));
  await expect(apiPage('/movies')).rejects.toMatchObject({ code: 'INVALID_API_RESPONSE' });

  const page = {
    success: true,
    data: [],
    meta: { pagination: { page: 1, limit: 20, totalPages: 0, totalItems: 0 } },
  };
  respond(Response.json(page));
  await expect(apiPage('/movies')).resolves.toEqual(page);
});

it.each([
  ['RESOURCE_NOT_FOUND', true],
  ['ROUTE_NOT_FOUND', false],
])('only treats a resource error as missing when the server returns %s', async (code, missing) => {
  respond(
    Response.json(
      {
        success: false,
        error: { code, message: 'Resource or route missing.', details: null },
        meta: { requestId: 'test' },
      },
      { status: 404 },
    ),
  );
  const result = apiClient('/movies/test');
  await expect(result).rejects.toMatchObject({ requestId: 'test' });
  await expect(result).rejects.toSatisfy((error: unknown) => isResourceNotFound(error) === missing);
});

it('preserves the status of a non-JSON gateway response', async () => {
  respond(new Response('<html>Bad Gateway</html>', { status: 502 }));
  await expect(apiClient('/movies')).rejects.toMatchObject({
    status: 502,
    code: 'INVALID_API_RESPONSE',
  });
});
