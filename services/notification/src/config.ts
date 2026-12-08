import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
dotenv.config({ path: path.join(repoRoot, '.env') });

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  LOG_LEVEL: z.string().default('info'),
  NOTIFICATION_PORT: z.coerce.number().int().positive().default(3002),
  CORS_ORIGIN: z.string().min(1),
  NOTIFICATION_API_KEY: z.string().min(1).optional(),
  SERVICE_API_KEY: z.string().min(1).optional(),
  SMTP_HOST: z.string().min(1).default('localhost'),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  MAIL_FROM: z.email().default('no-reply@cinema.local'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Invalid notification-service configuration: ${issues.join('; ')}`);
}

const env = parsed.data;

export const config = {
  env: env.NODE_ENV,
  port: env.NOTIFICATION_PORT,
  logLevel: env.LOG_LEVEL,
  corsOrigin: env.CORS_ORIGIN,
  serviceKey: env.NOTIFICATION_API_KEY ?? env.SERVICE_API_KEY,
  smtp: { host: env.SMTP_HOST, port: env.SMTP_PORT, from: env.MAIL_FROM },
};
