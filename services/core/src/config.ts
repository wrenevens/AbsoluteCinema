import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
dotenv.config({ path: path.join(repoRoot, '.env') });

const booleanString = z.enum(['true', 'false']).transform((value) => value === 'true');
const privatePaymentJwk = z.object({
  kty: z.literal('OKP'),
  crv: z.literal('Ed25519'),
  kid: z.string().min(1),
  x: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  d: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  LOG_LEVEL: z.string().default('info'),
  CORE_PORT: z.coerce.number().int().positive().default(3000),
  /** Comma-separated list of allowed SPA origins. */
  SERVICE_API_KEY: z.string().min(1).optional(),
  PAYMENT_INTERNAL_URL: z.url().optional(),
  PAYMENT_MODE: z.enum(['simulated', 'ap-bank']).default('simulated'),
  PAYMENT_API_URL: z
    .url()
    .optional()
    .or(z.literal(''))
    .transform((value) => value || undefined),
  PAYMENT_SERVICE_PRIVATE_JWK: z.string().optional(),
  PAYMENT_WEBHOOK_SECRET: z
    .string()
    .min(32)
    .optional()
    .or(z.literal(''))
    .transform((value) => value || undefined),
  PAYMENT_PORT: z.coerce.number().int().positive().default(3001),
  NOTIFICATION_PORT: z.coerce.number().int().positive().default(3002),
  NOTIFICATION_INTERNAL_URL: z.url().optional(),
  NOTIFICATION_API_KEY: z.string().min(1).optional(),
  NOTIFICATION_OUTBOX_SECRET: z.string().min(32).optional(),
  CORS_ORIGIN: z.string().min(1),
  /** Number of reverse proxies in front of the service (for client IPs in rate limits). */
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  CORE_DB_HOST: z.string().min(1),
  CORE_DB_PORT: z.coerce.number().int().positive(),
  CORE_DB_USER: z.string().min(1),
  CORE_DB_PASSWORD: z.string().min(1),
  CORE_DB_NAME: z.string().min(1),

  OPENAI_BASE_URL: z.string().trim().optional(),
  OPENAI_API_KEY: z.string().trim().optional(),
  OPENAI_MODEL: z.string().trim().max(150).optional(),
  CHAT_HISTORY_KEY: z.string().optional(),

  // Authentication (docs/api/conventions.md section 7).
  JWT_ACCESS_SECRET: z
    .string()
    .refine((value) => Buffer.byteLength(value, 'utf8') >= 32, 'must be at least 32 bytes'),
  JWT_ISSUER: z.string().min(1).default('cinema-core'),
  JWT_AUDIENCE: z.string().min(1).default('cinema-client'),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(900).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  /** Secure flag on the refresh cookie. Only set to false for plain-http local setups. */
  COOKIE_SECURE: booleanString.default(true),
  /** Base URL of the SPA, used for email verification and password reset links. */
  APP_BASE_URL: z.url().optional(),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Invalid core-service configuration: ${issues.join('; ')}`);
}

const env = parsed.data;
if (env.NODE_ENV === 'production' && !env.NOTIFICATION_OUTBOX_SECRET)
  throw Error('Production Core requires NOTIFICATION_OUTBOX_SECRET');
function bankConfig() {
  if (env.NODE_ENV === 'production' && env.PAYMENT_MODE !== 'ap-bank') {
    throw new Error('Production Core requires PAYMENT_MODE=ap-bank.');
  }
  if (env.PAYMENT_MODE !== 'ap-bank') return null;
  const {
    PAYMENT_API_URL: apiUrl,
    PAYMENT_SERVICE_PRIVATE_JWK: privateJwk,
    PAYMENT_WEBHOOK_SECRET: webhookSecret,
  } = env;
  if (!apiUrl || !webhookSecret)
    throw new Error('AP Bank mode requires PAYMENT_API_URL and PAYMENT_WEBHOOK_SECRET.');
  const url = new URL(apiUrl);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname.replace(/\/+$/, '') !== '/api/v1' ||
    (url.protocol !== 'https:' && !(env.NODE_ENV !== 'production' && url.protocol === 'http:'))
  ) {
    throw new Error('PAYMENT_API_URL must be a trusted Payment API base URL.');
  }
  let key: unknown;
  try {
    key = JSON.parse(privateJwk ?? '');
  } catch {
    /* Report the invalid field without its value. */
  }
  const parsedKey = privatePaymentJwk.safeParse(key);
  if (!parsedKey.success)
    throw new Error(
      'PAYMENT_SERVICE_PRIVATE_JWK must contain a private Ed25519 JWK with a key ID.',
    );
  return { apiUrl, privateJwk: parsedKey.data, webhookSecret };
}

function chatConfig() {
  const historyKey = env.CHAT_HISTORY_KEY ? Buffer.from(env.CHAT_HISTORY_KEY, 'base64url') : null;
  if (
    historyKey &&
    (historyKey.length !== 32 || historyKey.toString('base64url') !== env.CHAT_HISTORY_KEY)
  ) {
    throw new Error('CHAT_HISTORY_KEY must be a 32-byte unpadded base64url key.');
  }
  if (!env.OPENAI_API_KEY) return { provider: null, historyKey };
  if (!historyKey) throw new Error('OPENAI_API_KEY requires CHAT_HISTORY_KEY.');
  const url = new URL(env.OPENAI_BASE_URL || 'https://api.groq.com/openai/v1');
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.protocol !== 'https:' && !(env.NODE_ENV !== 'production' && url.protocol === 'http:'))
  ) {
    throw new Error('OPENAI_BASE_URL must be a trusted API base URL.');
  }
  return {
    historyKey,
    provider: {
      baseUrl: url.href.replace(/\/+$/, ''),
      apiKey: env.OPENAI_API_KEY,
      model: env.OPENAI_MODEL || 'openai/gpt-oss-20b',
    },
  };
}

const corsOrigins = env.CORS_ORIGIN.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const config = {
  env: env.NODE_ENV,
  port: env.CORE_PORT,
  logLevel: env.LOG_LEVEL,
  corsOrigins,
  payment: {
    bank: bankConfig(),
    serviceKey: env.SERVICE_API_KEY,
    url: env.PAYMENT_INTERNAL_URL ?? 'http://localhost:' + env.PAYMENT_PORT,
  },
  notification: {
    serviceKey: env.NOTIFICATION_API_KEY ?? env.SERVICE_API_KEY,
    secret: env.NOTIFICATION_OUTBOX_SECRET ?? env.JWT_ACCESS_SECRET,
    url: env.NOTIFICATION_INTERNAL_URL ?? 'http://localhost:' + env.NOTIFICATION_PORT,
  },
  trustProxy: env.TRUST_PROXY,
  chat: chatConfig(),
  auth: {
    accessSecret: env.JWT_ACCESS_SECRET,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    accessTtlSeconds: env.JWT_ACCESS_TTL_SECONDS,
    refreshTtlSeconds: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60,
    secureCookie: env.COOKIE_SECURE,
    appBaseUrl: env.APP_BASE_URL ?? corsOrigins[0],
  },
  db: {
    host: env.CORE_DB_HOST,
    port: env.CORE_DB_PORT,
    user: env.CORE_DB_USER,
    password: env.CORE_DB_PASSWORD,
    database: env.CORE_DB_NAME,
  },
};
