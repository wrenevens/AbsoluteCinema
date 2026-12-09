import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
dotenv.config({ path: path.join(repoRoot, '.env') });

const booleanString = z.enum(['true', 'false']).transform((value) => value === 'true');

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  LOG_LEVEL: z.string().default('info'),
  CORE_PORT: z.coerce.number().int().positive().default(3000),
  /** Comma-separated list of allowed SPA origins. */
  SERVICE_API_KEY: z.string().min(1).optional(),
  PAYMENT_INTERNAL_URL: z.url().optional(),
  PAYMENT_PORT: z.coerce.number().int().positive().default(3001),
  PAYMENT_MODE: z.enum(['ap-bank', 'simulated']).default('ap-bank'),
  PAYMENT_API_URL: z.url().optional(),
  PAYMENT_SERVICE_PRIVATE_JWK: z.string().optional(),
  PAYMENT_WEBHOOK_SECRET: z.string().min(32).optional(),
  NOTIFICATION_PORT: z.coerce.number().int().positive().default(3002),
  NOTIFICATION_INTERNAL_URL: z.url().optional(),
  NOTIFICATION_API_KEY: z.string().min(1).optional(),
  CORS_ORIGIN: z.string().min(1),
  /** Number of reverse proxies in front of the service (for client IPs in rate limits). */
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  CORE_DB_HOST: z.string().min(1),
  CORE_DB_PORT: z.coerce.number().int().positive(),
  CORE_DB_USER: z.string().min(1),
  CORE_DB_PASSWORD: z.string().min(1),
  CORE_DB_NAME: z.string().min(1),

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
  /** Email delivery: SMTP (Mailpit/real) or mock (log links to server console). */
  MAIL_DRIVER: z.enum(['smtp', 'mock']).default('smtp'),
  SMTP_HOST: z.string().min(1).default('localhost'),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  MAIL_FROM: z.string().min(1).default('no-reply@cinema.local'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Invalid core-service configuration: ${issues.join('; ')}`);
}

const env = parsed.data;
const corsOrigins = env.CORS_ORIGIN.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const config = {
  env: env.NODE_ENV,
  port: env.CORE_PORT,
  logLevel: env.LOG_LEVEL,
  corsOrigins,
  payment: {
    mode: env.PAYMENT_MODE,
    apiUrl: env.PAYMENT_API_URL ?? 'http://localhost:3001/api/v1',
    privateJwk: env.PAYMENT_SERVICE_PRIVATE_JWK,
    webhookSecret: env.PAYMENT_WEBHOOK_SECRET,
    serviceKey: env.SERVICE_API_KEY,
    url: env.PAYMENT_INTERNAL_URL ?? 'http://localhost:' + env.PAYMENT_PORT,
  },
  notification: {
    serviceKey: env.NOTIFICATION_API_KEY ?? env.SERVICE_API_KEY,
    url: env.NOTIFICATION_INTERNAL_URL ?? 'http://localhost:' + env.NOTIFICATION_PORT,
  },
  trustProxy: env.TRUST_PROXY,
  auth: {
    accessSecret: env.JWT_ACCESS_SECRET,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    accessTtlSeconds: env.JWT_ACCESS_TTL_SECONDS,
    refreshTtlSeconds: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60,
    secureCookie: env.COOKIE_SECURE,
    appBaseUrl: env.APP_BASE_URL ?? corsOrigins[0],
  },
  mailDriver: env.MAIL_DRIVER,
  smtp: {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    from: env.MAIL_FROM,
  },
  db: {
    host: env.CORE_DB_HOST,
    port: env.CORE_DB_PORT,
    user: env.CORE_DB_USER,
    password: env.CORE_DB_PASSWORD,
    database: env.CORE_DB_NAME,
  },
};
