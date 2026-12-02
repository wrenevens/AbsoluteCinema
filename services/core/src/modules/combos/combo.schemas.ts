import { z } from 'zod';
import { str, money } from '../../http/validation.js';
export const body = z.object({ name: str(100), price: money, description: z.string().nullable().optional(), imageUrl: z.string().max(2048).nullable().optional() }).strict();
export const query = z.object({ search: str(100).optional() });
