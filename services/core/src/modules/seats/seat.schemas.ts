import { z } from 'zod';
import { seatType } from '../../http/validation.js';
export const seatBody = z.object({ rowNo: z.number().int().min(1).max(100), colNo: z.number().int().min(1).max(100), type: seatType }).strict();
export const layoutBody = z.object({ seats: z.array(seatBody).min(1).max(10000).refine(a => new Set(a.map(s => s.rowNo + ':' + s.colNo)).size === a.length, 'Duplicate seat coordinates') }).strict();
