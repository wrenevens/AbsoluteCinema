import supertest from 'supertest';
// Test compatibility adapter: requests run through the real Express application.
export const testHandler = (app) => async (request) => {
  const url = new URL(request.url),
    method = request.method.toLowerCase();
  let call = supertest(app)
    [method](url.pathname + url.search)
    .set(Object.fromEntries(request.headers));
  if (!['get', 'head'].includes(method))
    call = call.set('Content-Type', 'application/json').send(await request.text());
  const result = await call;
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: result.headers,
  });
};
