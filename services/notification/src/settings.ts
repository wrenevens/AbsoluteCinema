import { z } from 'zod';
const schema = z.object({
  NODE_ENV: z.string().default('development'),
  LOG_LEVEL: z.string().default('info'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  NOTIFICATION_PORT: z.coerce.number().int().min(1).max(65535).default(3002),
  PORT: z.coerce.number().int().min(1).max(65535).optional(),
  CORS_ORIGIN: z.string().min(1),
  NOTIFICATION_API_KEY: z.string().min(1).optional(),
  SERVICE_API_KEY: z.string().min(1).optional(),
  SMTP_HOST: z.string().min(1).default('localhost'),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  SMTP_SECURE: z.enum(['true', 'false']).default('false'),
  SMTP_REQUIRE_TLS: z.enum(['true', 'false']).default('false'),
  SMTP_USER: z.string().min(1).optional(),
  SMTP_PASSWORD: z.string().min(1).optional(),
  EMAIL_PROVIDER: z.enum(['smtp', 'gmail_api', 'disabled']).default('smtp'),
  GMAIL_USER: z.email().optional(),
  GMAIL_CLIENT_ID: z.string().optional(),
  GMAIL_CLIENT_SECRET: z.string().optional(),
  GMAIL_REFRESH_TOKEN: z.string().optional(),
  NOTIFICATION_LINK_ORIGINS: z.string().optional(),
  NOTIFICATION_PAYMENT_ORIGINS: z.string().default('https://ap-bank.vercel.app'),
  MAIL_FROM: z.email().default('no-reply@cinema.local'),
});

export function notificationSettings(values: NodeJS.ProcessEnv) {
  const parsed = schema.safeParse(values);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid notification-service configuration: ${issues.join('; ')}`);
  }

  const env = parsed.data;
  if (Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASSWORD))
    throw Error('SMTP_USER and SMTP_PASSWORD must be supplied together');
  if (
    env.EMAIL_PROVIDER === 'gmail_api' &&
    (!env.GMAIL_USER ||
      !env.GMAIL_CLIENT_ID ||
      !env.GMAIL_CLIENT_SECRET ||
      !env.GMAIL_REFRESH_TOKEN)
  )
    throw Error('Gmail API credentials are required');
  if (
    env.NODE_ENV === 'production' &&
    env.EMAIL_PROVIDER === 'smtp' &&
    env.SMTP_SECURE !== 'true' &&
    env.SMTP_REQUIRE_TLS !== 'true'
  )
    throw Error('Production SMTP requires TLS');
  const origins = (value: string) =>
    value.split(',').map((s) => {
      const url = new URL(s.trim());
      if (
        !['http:', 'https:'].includes(url.protocol) ||
        url.username ||
        url.password ||
        url.pathname !== '/' ||
        url.search ||
        url.hash
      )
        throw Error('Link origins must be HTTP(S) origins');
      return url.origin;
    });
  if (
    env.NODE_ENV === 'production' &&
    Buffer.byteLength(env.NOTIFICATION_API_KEY ?? env.SERVICE_API_KEY ?? '') < 32
  )
    throw Error('Production Notification requires a >=32-character API key');

  return {
    env: env.NODE_ENV,
    trustProxy: env.TRUST_PROXY,
    port: env.PORT ?? env.NOTIFICATION_PORT,
    logLevel: env.LOG_LEVEL,
    corsOrigin: env.CORS_ORIGIN,
    serviceKey: env.NOTIFICATION_API_KEY ?? env.SERVICE_API_KEY,
    linkOrigins: origins(env.NOTIFICATION_LINK_ORIGINS ?? env.CORS_ORIGIN),
    paymentOrigins: origins(env.NOTIFICATION_PAYMENT_ORIGINS),
    provider: env.EMAIL_PROVIDER,
    gmail: {
      user: env.GMAIL_USER,
      clientId: env.GMAIL_CLIENT_ID,
      clientSecret: env.GMAIL_CLIENT_SECRET,
      refreshToken: env.GMAIL_REFRESH_TOKEN,
    },
    smtp: {
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      from: env.GMAIL_USER ?? env.MAIL_FROM,
      secure: env.SMTP_SECURE === 'true',
      requireTLS: env.SMTP_REQUIRE_TLS === 'true',
      user: env.SMTP_USER,
      pass: env.SMTP_PASSWORD,
    },
  };
}
