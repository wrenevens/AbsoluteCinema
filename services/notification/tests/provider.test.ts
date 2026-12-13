import nodemailer, { type Transporter } from 'nodemailer';
import { afterEach, expect, it, vi } from 'vitest';
import { createEmailSender, type ProviderOptions } from '../src/provider.js';

const options: ProviderOptions = {
  provider: 'gmail_api',
  smtp: { host: 'smtp.example.test', port: 465, secure: true, requireTLS: false },
  gmail: {
    user: 'sender@example.test',
    clientId: 'id',
    clientSecret: 'PRIVATE',
    refreshToken: 'PRIVATE',
  },
};
const mail = {
  from: 'sender@example.test',
  to: 'receiver@example.test',
  subject: 'Test',
  text: 'Test',
};
const authorization = () => Response.json({ access_token: 'token-1', expires_in: 3600 });
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('disabled mode rejects without contacting a provider', async () => {
  const fetcher = vi.fn<typeof fetch>();
  await expect(
    createEmailSender({ ...options, provider: 'disabled' }, fetcher).sendMail(mail),
  ).rejects.toThrow('not configured');
  expect(fetcher).not.toHaveBeenCalled();
});

it('authenticated SMTP retains TLS and bounded transport timeouts', () => {
  const transport = { sendMail: vi.fn() } as unknown as Transporter;
  const create = vi.spyOn(nodemailer, 'createTransport').mockReturnValueOnce(transport);
  createEmailSender({
    ...options,
    provider: 'smtp',
    smtp: { ...options.smtp, user: 'sender@example.test', pass: 'PRIVATE' },
  });
  expect(create).toHaveBeenCalledWith(
    expect.objectContaining({
      secure: true,
      auth: { user: 'sender@example.test', pass: 'PRIVATE' },
      connectionTimeout: 5000,
      socketTimeout: 10000,
      disableFileAccess: true,
      disableUrlAccess: true,
    }),
  );
});

it('local SMTP does not invent authentication credentials', () => {
  const create = vi
    .spyOn(nodemailer, 'createTransport')
    .mockReturnValueOnce({ sendMail: vi.fn() } as unknown as Transporter);
  createEmailSender({ ...options, provider: 'smtp' });
  expect(create).toHaveBeenCalledWith(expect.objectContaining({ auth: undefined }));
});

it('rejected OAuth does not leak response secrets or attempt delivery', async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ error: 'PRIVATE' }, { status: 401 }));
  await expect(createEmailSender(options, fetcher).sendMail(mail)).rejects.toThrow(
    'Gmail authorization unavailable',
  );
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it('malformed OAuth acceptance does not attempt delivery', async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ expires_in: 3600 }));
  await expect(createEmailSender(options, fetcher).sendMail(mail)).rejects.toThrow(
    'Gmail authorization unavailable',
  );
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it('Gmail rejection is never returned as acceptance', async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(authorization())
    .mockResolvedValueOnce(Response.json({ error: 'PRIVATE' }, { status: 503 }));
  await expect(createEmailSender(options, fetcher).sendMail(mail)).rejects.toThrow(
    'Gmail did not accept message',
  );
});

it('invalidated Gmail authorization refreshes before the next attempt', async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(authorization())
    .mockResolvedValueOnce(Response.json({}, { status: 401 }))
    .mockResolvedValueOnce(Response.json({ access_token: 'token-2', expires_in: 3600 }))
    .mockResolvedValueOnce(Response.json({ id: 'accepted' }));
  const sender = createEmailSender(options, fetcher);
  await expect(sender.sendMail(mail)).rejects.toThrow();
  expect((await sender.sendMail(mail)).accepted).toEqual([mail.to]);
  expect(fetcher).toHaveBeenCalledTimes(4);
  expect(fetcher.mock.calls[3][1]?.headers).toEqual(
    expect.objectContaining({ Authorization: 'Bearer token-2' }),
  );
});

it('refreshes a cached token before expiry', async () => {
  const now = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2041-01-01T00:00:00Z'));
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ access_token: 'token-1', expires_in: 120 }))
    .mockResolvedValueOnce(Response.json({ id: 'first' }))
    .mockResolvedValueOnce(Response.json({ access_token: 'token-2', expires_in: 3600 }))
    .mockResolvedValueOnce(Response.json({ id: 'second' }));
  const sender = createEmailSender(options, fetcher);
  await sender.sendMail(mail);
  now.mockReturnValue(Date.parse('2041-01-01T00:01:40Z'));
  await sender.sendMail(mail);
  expect(fetcher).toHaveBeenCalledTimes(4);
  expect(fetcher.mock.calls[3][1]?.headers).toEqual(
    expect.objectContaining({ Authorization: 'Bearer token-2' }),
  );
});

it('a Gmail success response missing a message ID is uncertain delivery', async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(authorization())
    .mockResolvedValueOnce(Response.json({}));
  await expect(createEmailSender(options, fetcher).sendMail(mail)).rejects.toThrow(
    'Gmail response missing ID',
  );
});
