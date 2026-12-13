import { expect, it } from 'vitest';
import { notificationSettings } from '../src/settings.js';
const base = { NODE_ENV: 'test', CORS_ORIGIN: 'http://localhost:5173', EMAIL_PROVIDER: 'smtp' };
it('supports the Render PORT and explicit disabled-provider bootstrap', () => {
  const c = notificationSettings({ ...base, PORT: '10000', EMAIL_PROVIDER: 'disabled' });
  expect(c.port).toBe(10000);
  expect(c.provider).toBe('disabled');
});
it('requires SMTP username and password together', () => {
  expect(() => notificationSettings({ ...base, SMTP_USER: 'sender@example.test' })).toThrow();
  expect(() => notificationSettings({ ...base, SMTP_PASSWORD: 'secret' })).toThrow();
});
it('requires Gmail OAuth fields only for the Gmail API adapter', () => {
  expect(() => notificationSettings({ ...base, EMAIL_PROVIDER: 'gmail_api' })).toThrow();
  const c = notificationSettings({
    ...base,
    EMAIL_PROVIDER: 'gmail_api',
    GMAIL_USER: 'sender@example.test',
    GMAIL_CLIENT_ID: 'id',
    GMAIL_CLIENT_SECRET: 'secret',
    GMAIL_REFRESH_TOKEN: 'refresh',
  });
  expect(c.provider).toBe('gmail_api');
});
it('rejects weak or missing production service keys', () => {
  expect(() =>
    notificationSettings({
      ...base,
      NODE_ENV: 'production',
      EMAIL_PROVIDER: 'disabled',
      NOTIFICATION_API_KEY: 'short',
    }),
  ).toThrow();
});
it('refuses plaintext production SMTP', () => {
  expect(() =>
    notificationSettings({ ...base, NODE_ENV: 'production', NOTIFICATION_API_KEY: 'x'.repeat(32) }),
  ).toThrow('TLS');
});
it('accepts secure Gmail SMTP and STARTTLS configurations', () => {
  for (const tls of [{ SMTP_SECURE: 'true' }, { SMTP_REQUIRE_TLS: 'true' }])
    expect(
      notificationSettings({
        ...base,
        NODE_ENV: 'production',
        NOTIFICATION_API_KEY: 'x'.repeat(32),
        ...tls,
      }).provider,
    ).toBe('smtp');
});
it('rejects link origins with credentials, paths or unsafe protocols', () => {
  for (const value of [
    'https://user:password@cinema.test',
    'https://cinema.test/path',
    'javascript:alert(1)',
  ])
    expect(() => notificationSettings({ ...base, NOTIFICATION_LINK_ORIGINS: value })).toThrow();
});
it('does not reflect secret SMTP values in configuration errors', () => {
  expect(() => notificationSettings({ ...base, SMTP_PASSWORD: 'SUPER_PRIVATE' })).not.toThrow(
    'SUPER_PRIVATE',
  );
});
