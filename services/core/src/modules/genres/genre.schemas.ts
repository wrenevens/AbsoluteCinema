import { z } from 'zod';

export const genreIdParamSchema = z.object({
  genreId: z.uuid(),
});

export const listGenresQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().min(1).max(100).optional(),
  sortBy: z.enum(['name', 'createdAt']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const createGenreBodySchema = z
  .object({
    name: z.string().trim().min(1).max(50),
  })
  .strict();

export const updateGenreBodySchema = z
  .object({
    name: z.string().trim().min(1).max(50),
  })
  .strict();

export type GenreDto = {
  id: string;
  name: string;
  createdAt: string;
};

export type ListGenresQuery = z.infer<typeof listGenresQuerySchema>;
export type CreateGenreBody = z.infer<typeof createGenreBodySchema>;
export type UpdateGenreBody = z.infer<typeof updateGenreBodySchema>;
