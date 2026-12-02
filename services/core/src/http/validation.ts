import { z } from 'zod';
import { ApiError } from './errors.js';
export function parse<T>(schema: z.ZodType<T>, value: unknown, status = 422): T {
    const result = schema.safeParse(value);
    if (result.success)
        return result.data;
    throw new ApiError(status, 'VALIDATION_ERROR', 'Invalid request.', result.error.issues.map(i => ({ field: i.path.join('.'), message: i.message })));
}
export const uuid = z.uuid();
export const seatType = z.enum(['regular', 'vip', 'couple']);
export const format = z.enum(['2D', '3D', 'IMAX']);
export const money = z.number().int().min(0).max(2147483647);
export const str = (n: number) => z.string().trim().min(1).max(n);
export const pageSchema = z.object({ page: z.coerce.number().int().min(1).max(1000000).default(1), limit: z.coerce.number().int().min(1).max(100).default(20), sortOrder: z.enum(['asc', 'desc']).default('desc') });
export const camel = (key: string) => key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
export const snake = (key: string) => key.replace(/[A-Z]/g, c => '_' + c.toLowerCase());
export function columns(data: Record<string, unknown>) { return Object.fromEntries(Object.entries(data).map(([k, v]) => [snake(k), v])); }
export function dto(row: Record<string, unknown>, fields: string[]) { return Object.fromEntries(fields.map(k => [camel(k), row[k] instanceof Date ? (row[k] as Date).toISOString() : row[k]])); }
export function missing() { return new ApiError(404, 'RESOURCE_NOT_FOUND', 'Resource not found.'); }
