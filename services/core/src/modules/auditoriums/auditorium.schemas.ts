import { z } from 'zod';
import { str } from '../../http/validation.js';
export const body = z.object({ name: str(50), width: z.number().int().min(1).max(100), height: z.number().int().min(1).max(100) }).strict();
export const query = z.object({});
