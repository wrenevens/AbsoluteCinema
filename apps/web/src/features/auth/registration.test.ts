import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../services/apiClient';
import {
  accountPhoneDigits,
  passwordIssue,
  registerAccount,
  resendVerification,
  verificationRequestError,
  verificationTokenPattern,
  verifyEmail,
} from './registration';

function mockResponse(data: unknown, status: number) {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json(data, { status }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

it('accepts familiar Vietnamese phone formats without changing the stored digit representation', () => {
  expect(accountPhoneDigits('0912 345 678')).toBe('0912345678');
  expect(accountPhoneDigits('+84 912 345 678')).toBe('84912345678');
  expect(accountPhoneDigits('0912abc678')).toBeNull();
  expect(accountPhoneDigits('')).toBe('');
});

describe('registration password policy', () => {
  it.each(['Cinema42', `a1${'é'.repeat(35)}`])('accepts a valid password', (password) => {
    expect(passwordIssue(password)).toBeUndefined();
  });

  it.each([
    ['a1', 'ít nhất 8 ký tự'],
    ['onlyletters', 'một chữ số'],
    ['12345678', 'một chữ cái'],
    [`a1${'é'.repeat(36)}`, '72 byte'],
  ])('rejects a password outside the Core policy', (password, message) => {
    expect(passwordIssue(password)).toContain(message);
  });
});

describe('account onboarding API', () => {
  it('posts the customer fields and returns the registered email', async () => {
    const fetch = mockResponse(
      { success: true, data: { email: 'member@example.test', emailVerified: false }, meta: null },
      201,
    );
    await expect(
      registerAccount({
        email: ' Member@Example.Test ',
        password: 'Cinema42',
        fullName: '  New Member ',
        phoneNumber: ' ',
      }),
    ).resolves.toBe('member@example.test');
    const [url, options] = fetch.mock.calls[0];
    expect(url).toEqual(expect.stringMatching(/\/api\/v1\/auth\/register$/));
    expect(options?.method).toBe('POST');
    expect(JSON.parse(String(options?.body))).toEqual({
      email: 'member@example.test',
      password: 'Cinema42',
      fullName: 'New Member',
    });
  });

  it('preserves the duplicate email code for a field-level error', async () => {
    mockResponse(
      {
        success: false,
        error: {
          code: 'DUPLICATE_RESOURCE',
          message: 'An account with this email already exists.',
          details: null,
        },
        meta: { requestId: 'test' },
      },
      409,
    );
    await expect(
      registerAccount({ email: 'member@example.test', password: 'Cinema42' }),
    ).rejects.toMatchObject({ status: 409, code: 'DUPLICATE_RESOURCE' });
  });

  it('recognizes the token shape and sends the token in a POST body', async () => {
    const token = `ab_-${'x'.repeat(39)}`;
    expect(verificationTokenPattern.test(token)).toBe(true);
    expect(verificationTokenPattern.test(`${token}=`)).toBe(false);
    const fetch = mockResponse({ success: true, data: { emailVerified: true }, meta: null }, 200);
    await expect(verifyEmail(token)).resolves.toBeUndefined();
    const [url, options] = fetch.mock.calls[0];
    expect(url).toEqual(expect.stringMatching(/\/auth\/verify-email$/));
    expect(options).toMatchObject({ method: 'POST', referrerPolicy: 'no-referrer' });
    expect(JSON.parse(String(options?.body))).toEqual({ token });
  });

  it('preserves the invalid token code for recovery', async () => {
    mockResponse(
      {
        success: false,
        error: { code: 'INVALID_TOKEN', message: 'Token is invalid or expired.', details: null },
        meta: { requestId: 'test' },
      },
      422,
    );
    await expect(verifyEmail('x'.repeat(43))).rejects.toMatchObject({
      status: 422,
      code: 'INVALID_TOKEN',
    });
  });

  it('accepts the generic resend response and sends only the email', async () => {
    const fetch = mockResponse({ success: true, data: null, meta: null }, 202);
    await expect(resendVerification(' Member@Example.Test ')).resolves.toBeUndefined();
    const [url, options] = fetch.mock.calls[0];
    expect(url).toEqual(expect.stringMatching(/\/auth\/resend-verification$/));
    expect(JSON.parse(String(options?.body))).toEqual({ email: 'member@example.test' });
  });

  it('maps rate limits without relying on the server message', () => {
    expect(verificationRequestError(new ApiError(429))).toContain('quá nhiều lần');
  });
});
