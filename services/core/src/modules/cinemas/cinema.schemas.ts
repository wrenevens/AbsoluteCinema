import { z } from 'zod';
import { str } from '../../http/validation.js';
export const body = z.object({ name: str(100), address: str(255), city: str(100), phoneNumber: z.string().max(20).nullable().optional() }).strict();
export const query = z.object({ search: str(100).optional(), city: str(100).optional() });
