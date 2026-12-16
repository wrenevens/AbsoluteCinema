import { z } from 'zod';

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((value) => !value.includes('\0'));
export const comboIdSchema = z.object({ comboId: z.uuid() });
export const comboQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: text(100).optional(),
  sortBy: z.enum(['name', 'price', 'createdAt']).default('name'),
  sortOrder: z.enum(['asc', 'desc']).default('asc'),
});
export const createComboSchema = z.strictObject({
  name: text(100).refine(Boolean),
  price: z.number().int().min(0).max(2147483647),
  description: text(2000).nullable().optional(),
  imageUrl: text(2048).nullable().optional(),
});
export const comboPatchFields = createComboSchema.partial();
export const updateComboSchema = comboPatchFields.refine(
  (value) => Object.keys(value).length > 0,
  'Provide at least one field to update.',
);
export type ComboQuery = z.infer<typeof comboQuerySchema>;
export type NewCombo = z.infer<typeof createComboSchema>;
export type ComboPatch = z.infer<typeof updateComboSchema>;
