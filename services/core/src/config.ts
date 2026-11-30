import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
dotenv.config({ path: path.join(repoRoot, '.env') });

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  LOG_LEVEL: z.string().default('info'),
  CORE_PORT: z.coerce.number().int().positive().default(3000),
  CORS_ORIGIN: z.string().min(1),
  CORE_DB_HOST: z.string().min(1),
  CORE_DB_PORT: z.coerce.number().int().positive(),
  CORE_DB_USER: z.string().min(1),
  CORE_DB_PASSWORD: z.string().min(1),
  CORE_DB_NAME: z.string().min(1),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Invalid core-service configuration: ${issues.join('; ')}`);
}

const env = parsed.data;

export const config = {
  env: env.NODE_ENV,
  port: env.CORE_PORT,
  logLevel: env.LOG_LEVEL,
  corsOrigin: env.CORS_ORIGIN,
  db: {
    host: env.CORE_DB_HOST,
    port: env.CORE_DB_PORT,
    user: env.CORE_DB_USER,
    password: env.CORE_DB_PASSWORD,
    database: env.CORE_DB_NAME,
  },
};
