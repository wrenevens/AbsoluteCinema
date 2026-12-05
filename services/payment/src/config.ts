import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
dotenv.config({ path: path.join(repoRoot, '.env') });

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  LOG_LEVEL: z.string().default('info'),
  PAYMENT_PORT: z.coerce.number().int().positive().default(3001),
  SERVICE_API_KEY: z.string().min(1).optional(),
  CORS_ORIGIN: z.string().min(1),
  PAYMENT_DB_HOST: z.string().min(1),
  PAYMENT_DB_PORT: z.coerce.number().int().positive(),
  PAYMENT_DB_USER: z.string().min(1),
  PAYMENT_DB_PASSWORD: z.string().min(1),
  PAYMENT_DB_NAME: z.string().min(1),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Invalid payment-service configuration: ${issues.join('; ')}`);
}

const env = parsed.data;

export const config = {
  env: env.NODE_ENV,
  port: env.PAYMENT_PORT,
  logLevel: env.LOG_LEVEL,
  serviceKey: env.SERVICE_API_KEY,
  corsOrigin: env.CORS_ORIGIN,
  db: {
    host: env.PAYMENT_DB_HOST,
    port: env.PAYMENT_DB_PORT,
    user: env.PAYMENT_DB_USER,
    password: env.PAYMENT_DB_PASSWORD,
    database: env.PAYMENT_DB_NAME,
  },
};
