import { z } from 'zod';

export const cinemaIdParamSchema = z.object({
  cinemaId: z.uuid(),
});

export const listCinemasQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().min(1).max(100).optional(),
  city: z.string().trim().min(1).max(100).optional(),
  sortBy: z.enum(['name', 'city', 'createdAt']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const createCinemaBodySchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    address: z.string().trim().min(1).max(255),
    city: z.string().trim().min(1).max(100),
    phoneNumber: z.string().trim().min(1).max(20).nullable().optional(),
  })
  .strict();

export const updateCinemaBodySchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    address: z.string().trim().min(1).max(255).optional(),
    city: z.string().trim().min(1).max(100).optional(),
    phoneNumber: z.string().trim().min(1).max(20).nullable().optional(),
  })
  .strict();

export type CinemaDto = {
  id: string;
  name: string;
  address: string;
  city: string;
  phoneNumber: string | null;
  createdAt: string;
};

export type ListCinemasQuery = z.infer<typeof listCinemasQuerySchema>;
export type CreateCinemaBody = z.infer<typeof createCinemaBodySchema>;
export type UpdateCinemaBody = z.infer<typeof updateCinemaBodySchema>;
