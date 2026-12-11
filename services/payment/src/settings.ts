import { z } from 'zod';
import type { JWK } from 'jose';
const publicKeySchema = z
  .object({
    kty: z.literal('OKP'),
    crv: z.literal('Ed25519'),
    kid: z.string().min(1),
    x: z.string().min(1),
    d: z.never().optional(),
  })
  .passthrough();
const jwksSchema = z.object({ keys: z.array(publicKeySchema).min(1) });
const configSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PAY_LOCAL: z.enum(['true', 'false']).default('false'),
  DATABASE_URL: z.string().url(),
  DATABASE_SSL_MODE: z.enum(['require', 'verify-full', 'disable']).default('require'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  PAY_WORKER_INTERVAL_MS: z.coerce.number().int().min(1000).max(60000).default(5000),
  PAY_BANK_URL: z.string().url(),
  PAY_BANK_APP_URL: z.string().url(),
  PAY_BANK_PUBLISHABLE_KEY: z.string().min(1),
  PAY_BANK_KEY: z.string().regex(/^[0-9a-f-]{36}\.[0-9a-f]{64}$/i),
  PAY_CORE_JWKS: z.string().min(1),
  PAY_CORE_WEBHOOK_SECRET: z.string().min(32),
  PAY_WORKER_SECRET: z.string().min(32).optional(),
  PAY_CORE_DELIVERY_ENABLED: z.enum(['true', 'false']).default('true'),
  PAY_CORE_WEBHOOK_URL: z.string().url().optional(),
  CORS_ORIGIN: z.string().default(''),
  LOG_LEVEL: z.enum(['silent', 'fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  PAY_RATE_LIMIT: z.coerce.number().int().min(1).max(10000).default(300),
  PAYMENT_MODE: z.enum(['ap-bank', 'simulated']).default('ap-bank'),
  SERVICE_API_KEY: z.string().min(1).optional(),
  PAY_ENABLE_LEGACY_REFUNDS: z.enum(['true', 'false']).default('false'),
});
export function settings(env: NodeJS.ProcessEnv = process.env) {
  const databaseUrl =
    env.DATABASE_URL ??
    (env.PAYMENT_DB_HOST
      ? `postgresql://${encodeURIComponent(env.PAYMENT_DB_USER ?? 'payment_app')}:${encodeURIComponent(env.PAYMENT_DB_PASSWORD ?? '')}@${env.PAYMENT_DB_HOST}:${env.PAYMENT_DB_PORT ?? '5432'}/${env.PAYMENT_DB_NAME ?? 'cinema_payment_db'}`
      : undefined);
  const parsed = configSchema.safeParse({
    ...env,
    DATABASE_URL: databaseUrl,
    PORT: env.PORT ?? env.PAYMENT_PORT,
    PAY_CORE_WEBHOOK_URL: env.PAY_CORE_WEBHOOK_URL?.trim() || undefined,
  });
  if (!parsed.success)
    throw Error(
      'Invalid Payment configuration: ' +
        [...new Set(parsed.error.issues.map((issue) => issue.path.join('.')))].join(', '),
    );
  const c = parsed.data,
    database = new URL(c.DATABASE_URL),
    local = c.NODE_ENV !== 'production' && c.PAY_LOCAL === 'true';
  if (
    !['postgres:', 'postgresql:'].includes(database.protocol) ||
    /(?:^|\.)(?:supabase\.co|supabase\.com)$/.test(database.hostname)
  )
    throw Error('Payment requires its separate PostgreSQL database');
  if (c.DATABASE_SSL_MODE === 'disable' && !local)
    throw Error('DATABASE_SSL_MODE must require TLS outside explicit local development');
  const url = (value: string, name: string) => {
    const u = new URL(value);
    if (u.username || u.password || !['https:', ...(local ? ['http:'] : [])].includes(u.protocol))
      throw Error(name + ' must be an HTTPS URL');
    return value.replace(/\/+$/, '');
  };
  let keys: unknown;
  try {
    keys = JSON.parse(c.PAY_CORE_JWKS);
  } catch {
    throw Error('PAY_CORE_JWKS must contain only public Ed25519 keys');
  }
  const jwks = jwksSchema.safeParse(keys);
  if (!jwks.success) throw Error('PAY_CORE_JWKS must contain only public Ed25519 keys');
  if (c.PAY_CORE_DELIVERY_ENABLED === 'true' && !c.PAY_CORE_WEBHOOK_URL)
    throw Error('Missing PAY_CORE_WEBHOOK_URL');
  if (c.PAY_ENABLE_LEGACY_REFUNDS === 'true' && !c.SERVICE_API_KEY)
    throw Error('Missing SERVICE_API_KEY for legacy refunds');
  return {
    databaseUrl: c.DATABASE_URL,
    sslMode: c.DATABASE_SSL_MODE,
    port: c.PORT,
    interval: c.PAY_WORKER_INTERVAL_MS,
    jwks: jwks.data as { keys: JWK[] },
    workerSecret: c.PAY_WORKER_SECRET,
    bankKey: c.PAY_BANK_KEY,
    bankUrl: url(c.PAY_BANK_URL, 'PAY_BANK_URL'),
    bankAppUrl: url(c.PAY_BANK_APP_URL, 'PAY_BANK_APP_URL'),
    bankPublicKey: c.PAY_BANK_PUBLISHABLE_KEY,
    webhookUrl: c.PAY_CORE_WEBHOOK_URL
      ? url(c.PAY_CORE_WEBHOOK_URL, 'PAY_CORE_WEBHOOK_URL')
      : undefined,
    webhookDeliveryEnabled: c.PAY_CORE_DELIVERY_ENABLED === 'true',
    webhookSecret: c.PAY_CORE_WEBHOOK_SECRET,
    corsOrigins: c.CORS_ORIGIN.split(',')
      .map((v) => v.trim())
      .filter(Boolean),
    logLevel: c.LOG_LEVEL,
    rateLimit: c.PAY_RATE_LIMIT,
    mode: c.PAYMENT_MODE,
    serviceKey: c.SERVICE_API_KEY,
    legacyRefunds: c.PAY_ENABLE_LEGACY_REFUNDS === 'true',
  };
}
export type PaymentConfig = ReturnType<typeof settings>;
