import { randomBytes } from 'node:crypto';
import express from 'express';
import type { Knex } from 'knex';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../src/http/errors.js';
import { createAuthenticate } from '../src/middleware/auth.js';
import { historyContext } from '../src/modules/chat/chat-context.js';
import { openHistory, sealHistory } from '../src/modules/chat/chat-history.js';
import { createChatRouter } from '../src/modules/chat/chat.router.js';
import type { ChatTurn } from '../src/modules/chat/chat.schemas.js';

const user = {
  id: '901d5871-896c-4663-9b7f-9fc956688884',
  sessionId: '2fe00766-fc3a-4059-8260-9588c94dc5d4',
  role: 'customer' as const,
  cinemaId: null,
};
const otherSession = '41b79d65-710e-4fc9-b2fd-8b40cd36ec45';
const key = randomBytes(32);
const turns: ChatTurn[] = [
  { role: 'user', content: 'Suất chiếu nào có vé?' },
  { role: 'assistant', content: 'Bạn muốn xem phim gì?' },
];

afterEach(() => vi.unstubAllGlobals());

function fixture() {
  const authenticate = createAuthenticate(async (token) => ({
    ...user,
    ...(token === 'other-session' && { sessionId: otherSession }),
    ...(token === 'staff' && { role: 'staff' as const }),
  }));
  const active = vi.fn().mockResolvedValue(true);
  const rows = [
    { format: '2D', seat_type: 'regular', price: 50_000 },
    { format: '2D', seat_type: 'vip', price: 60_000 },
    { format: '3D', seat_type: 'regular', price: 80_000 },
  ];
  const select = vi.fn(() => ({
    orderBy: async () => rows,
    where: ({ format, seat_type }: { format: string; seat_type: string }) => ({
      first: async () => rows.find((row) => row.format === format && row.seat_type === seat_type),
    }),
  }));
  const db = vi.fn(() => ({ select }));
  const app = express();
  app.use(express.json());
  app.use(
    '/api/v1',
    createChatRouter(
      db as unknown as Knex,
      {
        isSessionActive: active,
        findAccountById: async () => ({
          userId: user.id,
          email: 'test@example.invalid',
          passwordHash: 'unused',
          emailVerified: true,
          locked: false,
          role: user.role,
          cinemaId: null,
        }),
      },
      authenticate,
      {
        historyKey: key,
        provider: {
          baseUrl: 'https://example.invalid/openai/v1',
          apiKey: 'test',
          model: 'test-model',
        },
      },
    ),
  );
  app.use(errorHandler);
  return { app, db, active };
}

function completion(message: object, finish_reason: 'stop' | 'tool_calls') {
  return Response.json({
    choices: [{ message: { role: 'assistant', ...message }, finish_reason }],
  });
}

describe('customer chat', () => {
  it('rejects altered ciphertext and a different login for the same account', () => {
    const { history } = sealHistory(key, user, turns);
    expect(openHistory(key, user, history)).toEqual(turns);
    expect(openHistory(key, { ...user, sessionId: otherSession }, history)).toBeNull();
    const altered = Buffer.from(history, 'base64url');
    altered[altered.length - 1] ^= 1;
    expect(openHistory(key, user, altered.toString('base64url'))).toBeNull();
  });

  it('uses recent turns and reports the exact number of older words omitted', () => {
    const older = { role: 'user' as const, content: 'một hai '.repeat(800) };
    const result = historyContext([older, { role: 'assistant', content: 'ba' }, ...turns]);
    expect(result).toEqual({ messages: turns, omittedWords: 1601 });
  });

  it('keeps all turns in the history budget for a short conversation', () => {
    expect(historyContext(turns)).toEqual({ messages: turns, omittedWords: 0 });
  });

  it('requires authentication before loading history', async () => {
    const { app, active } = fixture();
    await request(app)
      .post('/api/v1/chat/history')
      .send({ history: sealHistory(key, user, turns).history })
      .expect(401);
    expect(active).not.toHaveBeenCalled();
  });

  it('rejects a blank message before contacting the chat provider', async () => {
    const { app } = fixture();
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    await request(app)
      .post('/api/v1/chat/messages')
      .set('Authorization', 'Bearer customer')
      .send({ message: ' ' })
      .expect(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('checks auth before upstream calls and returns null for a different active login', async () => {
    const { app, active, db } = fixture();
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const endpoint = '/api/v1/chat/messages';
    await request(app).post(endpoint).send({ message: 'Hello' }).expect(401);
    await request(app)
      .post(endpoint)
      .set('Authorization', 'Bearer staff')
      .send({ message: 'Hello' })
      .expect(403);
    active.mockResolvedValueOnce(false);
    await request(app)
      .post(endpoint)
      .set('Authorization', 'Bearer customer')
      .send({ message: 'Hello' })
      .expect(401);
    const { history } = sealHistory(key, user, turns);
    const restored = await request(app)
      .post('/api/v1/chat/history')
      .set('Authorization', 'Bearer other-session')
      .send({ history })
      .expect(200);
    expect(restored.body.data).toEqual({ messages: null });
    expect(fetch).not.toHaveBeenCalled();
    expect(db).not.toHaveBeenCalled();
  });

  it('looks up requested details and retries the answer without repeating catalog calls', async () => {
    const { app, db, active } = fixture();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        completion(
          {
            content: null,
            tool_calls: [
              {
                id: 'call_prices',
                type: 'function',
                function: {
                  name: 'search_catalog',
                  arguments: JSON.stringify({
                    resource: 'seat_prices',
                    format: '2D',
                    limit: 1,
                    page: 2,
                  }),
                },
              },
            ],
          },
          'tool_calls',
        ),
      )
      .mockResolvedValueOnce(
        completion(
          {
            content: null,
            tool_calls: [
              {
                id: 'call_price_details',
                type: 'function',
                function: {
                  name: 'get_catalog_details',
                  arguments: JSON.stringify({
                    resource: 'seat_prices',
                    ids: ['2D:vip'],
                    fields: ['price'],
                  }),
                },
              },
            ],
          },
          'tool_calls',
        ),
      )
      .mockRejectedValueOnce(new TypeError('temporary network error'))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(completion({ content: ' ' }, 'stop'))
      .mockResolvedValueOnce(
        completion({ content: 'Ghế VIP 2D giá 60.000 đồng.', tool_calls: null }, 'stop'),
      );
    vi.stubGlobal('fetch', fetch);
    const response = await request(app)
      .post('/api/v1/chat/messages')
      .set('Authorization', 'Bearer customer')
      .send({ message: 'Giá vé ghế VIP?', history: sealHistory(key, user, turns).history })
      .expect(200);
    expect(response.headers['cache-control']).toBe('no-store');
    const first = JSON.parse(fetch.mock.calls[0][1].body);
    expect(first.messages.map((message: ChatTurn) => message.role)).toEqual([
      'system',
      'user',
      'assistant',
      'user',
    ]);
    const second = JSON.parse(fetch.mock.calls[1][1].body);
    expect(JSON.parse(second.messages.at(-1).content)).toEqual({
      items: [{ id: '2D:vip' }],
      pagination: { page: 2, limit: 1, totalItems: 2, totalPages: 2 },
    });
    const third = JSON.parse(fetch.mock.calls[2][1].body);
    expect(JSON.parse(third.messages.at(-1).content)).toEqual({
      items: [{ id: '2D:vip', price: 60_000 }],
    });
    expect(fetch).toHaveBeenCalledTimes(6);
    expect(fetch.mock.calls.slice(2).map(([, request]) => request.body)).toEqual(
      Array.from({ length: 4 }, () => fetch.mock.calls[2][1].body),
    );
    expect(db).toHaveBeenCalledTimes(2);
    expect(db).toHaveBeenNthCalledWith(1, 'core.seat_prices');
    expect(db).toHaveBeenNthCalledWith(2, 'core.seat_prices');
    expect(active).toHaveBeenCalledTimes(4);
    const { history, messages } = response.body.data;
    expect(openHistory(key, user, history)).toEqual(messages);
    expect(messages).toHaveLength(4);
    expect(messages.at(-1)).toEqual({
      role: 'assistant',
      content: 'Ghế VIP 2D giá 60.000 đồng.',
    });
  });

  it('returns a rate-limit error after three retries', async () => {
    const { app } = fixture();
    const fetch = vi.fn(async () => new Response('provider details', { status: 429 }));
    vi.stubGlobal('fetch', fetch);
    const response = await request(app)
      .post('/api/v1/chat/messages')
      .set('Authorization', 'Bearer customer')
      .send({ message: 'Có phim gì?' })
      .expect(200);
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(response.body.data).toEqual({ status: 'error', error: { code: 'LLM_RATE_LIMITED' } });
  });

  it.each([
    { status: 401, headers: new Headers(), code: 'LLM_UNAVAILABLE' },
    { status: 429, headers: new Headers({ 'Retry-After': '60' }), code: 'LLM_RATE_LIMITED' },
  ])(
    'does not retry upstream $status when waiting would not help: $code',
    async ({ status, headers, code }) => {
      const { app } = fixture();
      const fetch = vi.fn(async () => new Response(null, { status, headers }));
      vi.stubGlobal('fetch', fetch);
      const response = await request(app)
        .post('/api/v1/chat/messages')
        .set('Authorization', 'Bearer customer')
        .send({ message: 'Có phim gì?' })
        .expect(200);
      expect(fetch).toHaveBeenCalledOnce();
      expect(response.body.data).toEqual({ status: 'error', error: { code } });
    },
  );

  it('answers with available data when the requested lookups exceed the remaining budget', async () => {
    const { app, db } = fixture();
    const calls = Array.from({ length: 6 }, (_, index) => ({
      id: `call_${index}`,
      type: 'function',
      function: {
        name: 'search_catalog',
        arguments: JSON.stringify({ resource: 'seat_prices', format: '2D' }),
      },
    }));
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(completion({ tool_calls: calls.slice(0, 4) }, 'tool_calls'))
      .mockResolvedValueOnce(completion({ tool_calls: calls.slice(4) }, 'tool_calls'))
      .mockResolvedValueOnce(completion({ content: 'Có hai loại ghế 2D.' }, 'stop'));
    vi.stubGlobal('fetch', fetch);

    const response = await request(app)
      .post('/api/v1/chat/messages')
      .set('Authorization', 'Bearer customer')
      .send({ message: 'Có những loại ghế 2D nào?' })
      .expect(200);

    const finalRequest = JSON.parse(fetch.mock.calls[2][1].body);
    expect(finalRequest.tool_choice).toBe('none');
    expect(finalRequest.messages.at(-2).tool_calls).toEqual([calls[4]]);
    expect(finalRequest.messages.at(-1).tool_call_id).toBe(calls[4].id);
    expect(db).toHaveBeenCalledTimes(5);
    expect(response.body.data.status).toBe('answered');
    expect(response.body.data.messages.at(-1).content).toBe('Có hai loại ghế 2D.');
  });

  it.each([
    'Tôi sẽ sử dụng search_catalog để lấy dữ liệu.',
    '🎬 **Câu trả lời nhanh**\n\nBạn muốn xem phim gì?',
    'Bạn muốn xem phim gì?\n\n**Lưu ý:** Hãy hỏi ngắn gọn.',
  ])('rewrites extra content before returning or saving an answer: %s', async (draft) => {
    const { app } = fixture();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(completion({ content: draft }, 'stop'))
      .mockResolvedValueOnce(completion({ content: 'Bạn muốn xem phim gì?' }, 'stop'));
    vi.stubGlobal('fetch', fetch);

    const response = await request(app)
      .post('/api/v1/chat/messages')
      .set('Authorization', 'Bearer customer')
      .send({ message: 'Bạn giúp được gì?' })
      .expect(200);

    expect(fetch).toHaveBeenCalledTimes(2);
    const retry = JSON.parse(fetch.mock.calls[1][1].body);
    expect(retry.tool_choice).toBe('none');
    expect(retry.messages).toHaveLength(2);
    const { history, messages } = response.body.data;
    expect(messages.at(-1)).toEqual({ role: 'assistant', content: 'Bạn muốn xem phim gì?' });
    expect(openHistory(key, user, history)).toEqual(messages);
  });

  it('rejects an answer that still exposes internal tools after three retries', async () => {
    const { app } = fixture();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(completion({ content: 'Tôi sẽ gọi search_catalog.' }, 'stop'))
      .mockImplementation(async () =>
        completion({ content: 'Hàm dùng tham số movieSort.' }, 'stop'),
      );
    vi.stubGlobal('fetch', fetch);

    const response = await request(app)
      .post('/api/v1/chat/messages')
      .set('Authorization', 'Bearer customer')
      .send({ message: 'Bạn giúp được gì?' })
      .expect(200);

    expect(fetch).toHaveBeenCalledTimes(4);
    expect(response.body.data).toEqual({
      status: 'error',
      error: { code: 'LLM_INVALID_RESPONSE' },
    });
  });
});
