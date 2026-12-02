import type { z } from 'zod';
import { ApiError } from './errors.js';

export function zodDetails(error: z.ZodError) {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}

/** Parse with Zod or throw VALIDATION_ERROR (400 for params/query, 422 for bodies). */
export function parseOrThrow<T>(
  schema: z.ZodType<T>,
  data: unknown,
  status: 400 | 422,
  message = status === 400 ? 'Invalid request parameters.' : 'Invalid request data.',
): T {
  const parsed = schema.safeParse(data);
  if (parsed.success) return parsed.data;
  throw new ApiError(status, 'VALIDATION_ERROR', message, zodDetails(parsed.error));
}
