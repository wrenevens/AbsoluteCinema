import nodemailer from 'nodemailer';
import type { EmailSender } from './email.router.js';

export type ProviderOptions = {
  provider: 'smtp' | 'gmail_api' | 'disabled';
  smtp: {
    host: string;
    port: number;
    secure: boolean;
    requireTLS: boolean;
    user?: string;
    pass?: string;
  };
  gmail: { user?: string; clientId?: string; clientSecret?: string; refreshToken?: string };
};
export function createEmailSender(
  config: ProviderOptions,
  fetcher: typeof fetch = fetch,
): EmailSender {
  if (config.provider === 'disabled')
    return {
      sendMail: async () => {
        throw Error('Email provider not configured');
      },
    };
  if (config.provider === 'smtp')
    return nodemailer.createTransport({
      ...config.smtp,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
  const composer = nodemailer.createTransport({
    streamTransport: true,
    buffer: true,
    newline: 'unix',
  });
  let token: { value: string; expires: number } | undefined;
  return {
    async sendMail(mail) {
      if (!token || token.expires < Date.now() + 60000) {
        const response = await fetcher('https://oauth2.googleapis.com/token', {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(10000),
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: config.gmail.clientId!,
            client_secret: config.gmail.clientSecret!,
            refresh_token: config.gmail.refreshToken!,
            grant_type: 'refresh_token',
          }),
        });
        const result = (await response.json()) as { access_token?: string; expires_in?: number };
        if (!response.ok || !result.access_token || !Number.isFinite(result.expires_in))
          throw Error('Gmail authorization unavailable');
        token = {
          value: result.access_token,
          expires: Date.now() + Number(result.expires_in) * 1000,
        };
      }
      const result = await composer.sendMail(mail);
      if (!Buffer.isBuffer(result.message)) throw Error('MIME message missing');
      const response = await fetcher(
        'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
        {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(10000),
          headers: { Authorization: `Bearer ${token.value}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ raw: Buffer.from(result.message).toString('base64url') }),
        },
      );
      if (response.status === 401) token = undefined;
      if (!response.ok) throw Error('Gmail did not accept message');
      const data = (await response.json()) as { id?: string };
      if (!data.id) throw Error('Gmail response missing ID');
      return { accepted: [mail.to], messageId: data.id };
    },
  };
}
