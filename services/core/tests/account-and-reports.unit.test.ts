import { describe, expect, it } from 'vitest';
import { historyContext, trimContextText } from '../src/modules/chat/chat-context.js';
import { chatMessageBody } from '../src/modules/chat/chat.schemas.js';
import { analyticsQuery } from '../src/modules/reports/analytics.router.js';
import { listUsersQuerySchema, setRoleBodySchema } from '../src/modules/users/user.schemas.js';

const cinemaId = '00000000-0000-4000-8000-000000000001';

describe('Chat unit', () => {
  it('trims whitespace around a customer message', () => {
    expect(chatMessageBody.parse({ message: '  Xin chào  ' })).toEqual({ message: 'Xin chào' });
  });

  it('rejects messages over the UTF-8 byte limit even when under the character limit', () => {
    expect(chatMessageBody.safeParse({ message: 'ế'.repeat(668) }).error?.issues[0]?.path).toEqual([
      'message',
    ]);
  });

  it('rejects a history envelope using non-base64url characters', () => {
    expect(
      chatMessageBody.safeParse({ message: 'Hello', history: 'a+/=' }).error?.issues[0]?.path,
    ).toEqual(['history']);
  });

  it('clips context at whole words using the byte size of serialized multibyte text', () => {
    const budget = Buffer.byteLength(JSON.stringify('vé mới'));
    expect(trimContextText('vé mới hôm nay', budget)).toEqual({
      content: 'vé mới',
      omittedWords: 2,
    });
  });

  it('keeps the newest complete exchange when earlier turns exceed the budget', () => {
    const recent = [
      { role: 'user', content: 'Any seats left?' },
      { role: 'assistant', content: 'Check the seat map.' },
    ] as const;
    expect(
      historyContext([
        { role: 'user', content: 'old '.repeat(1000) },
        { role: 'assistant', content: 'old reply' },
        ...recent,
      ]),
    ).toEqual({ messages: recent, omittedWords: 1002 });
  });
});

describe('Reports unit', () => {
  it('defaults the report to 30 days, auto granularity and the first page', () => {
    expect(analyticsQuery.parse({})).toEqual({
      range: '30d',
      granularity: 'auto',
      page: 1,
      limit: 100,
    });
  });

  it('treats explicit all filters as omitted filters', () => {
    expect(
      analyticsQuery.parse({ branchId: 'all', movieId: 'all', format: 'all', status: 'all' }),
    ).toMatchObject({
      branchId: undefined,
      movieId: undefined,
      format: undefined,
      status: undefined,
    });
  });

  it('retains a scoped branch, showtime status and numeric page from query strings', () => {
    expect(
      analyticsQuery.parse({ branchId: cinemaId, status: 'on_sale', page: '2', limit: '10' }),
    ).toMatchObject({ branchId: cinemaId, status: 'on_sale', page: 2, limit: 10 });
  });

  it.each([
    [{ range: 'quarter' }, 'range'],
    [{ from: '2026-02-30' }, 'from'],
    [{ movieId: 'not-a-uuid' }, 'movieId'],
    [{ granularity: 'hour' }, 'granularity'],
    [{ limit: '101' }, 'limit'],
  ] as const)('rejects invalid report filters %j', (filters, field) => {
    expect(analyticsQuery.safeParse(filters).error?.issues[0]?.path).toEqual([field]);
  });
});

describe('Users unit', () => {
  it.each(['staff', 'manager'])('accepts a cinema assignment for %s', (role) => {
    expect(setRoleBodySchema.parse({ role, cinemaId })).toEqual({ role, cinemaId });
  });

  it.each([
    ['staff', undefined],
    ['manager', null],
  ])('requires a cinema scope for %s', (role, scope) => {
    expect(setRoleBodySchema.safeParse({ role, cinemaId: scope }).error?.issues[0]?.path).toEqual([
      'cinemaId',
    ]);
  });

  it.each(['admin', 'customer'])('rejects a cinema scope for %s', (role) => {
    expect(setRoleBodySchema.safeParse({ role, cinemaId }).error?.issues[0]?.path).toEqual([
      'cinemaId',
    ]);
  });

  it('allows clearing the cinema scope when assigning an unscoped role', () => {
    expect(setRoleBodySchema.parse({ role: 'customer', cinemaId: null })).toEqual({
      role: 'customer',
      cinemaId: null,
    });
  });

  it('normalizes user search while retaining the cinema and role filters', () => {
    expect(
      listUsersQuerySchema.parse({ search: ' user@example.test ', cinemaId, role: 'manager' }),
    ).toEqual({
      search: 'user@example.test',
      cinemaId,
      role: 'manager',
      page: 1,
      limit: 20,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
  });
});
