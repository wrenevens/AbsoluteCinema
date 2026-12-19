import { z } from 'zod';
import { replaceSeatLayoutBodySchema } from '../seats/seat.schemas.js';

export const cinemaIdParamSchema = z.object({
  cinemaId: z.uuid(),
});

export const auditoriumIdParamSchema = z.object({
  auditoriumId: z.uuid(),
});

export const listAuditoriumsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(['name', 'createdAt']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const createAuditoriumBodySchema = z
  .object({
    name: z.string().trim().min(1).max(50),
    width: z.number().int().min(1).max(100),
    height: z.number().int().min(1).max(100),
    seats: replaceSeatLayoutBodySchema.shape.seats.optional(),
  })
  .strict()
  .superRefine(({ width, height, seats }, ctx) => {
    if (!seats) return;
    const occupied = new Set<number>();
    for (const [index, seat] of seats.entries()) {
      const lastCol = seat.colNo + (seat.type === 'couple' ? 1 : 0);
      if (seat.rowNo > height || lastCol > width) {
        ctx.addIssue({
          code: 'custom',
          path: ['seats', index],
          message: 'Seat exceeds auditorium boundaries.',
        });
        continue;
      }
      const firstCell = (seat.rowNo - 1) * width + seat.colNo;
      const lastCell = (seat.rowNo - 1) * width + lastCol;
      if (occupied.has(firstCell) || occupied.has(lastCell)) {
        ctx.addIssue({
          code: 'custom',
          path: ['seats', index],
          message: 'Seat overlaps an existing seat.',
        });
      }
      occupied.add(firstCell);
      occupied.add(lastCell);
    }
  });

export const updateAuditoriumBodySchema = z
  .object({
    name: z.string().trim().min(1).max(50).optional(),
    width: z.number().int().min(1).max(100).optional(),
    height: z.number().int().min(1).max(100).optional(),
  })
  .strict();

export type AuditoriumDto = {
  id: string;
  cinemaId: string;
  name: string;
  width: number;
  height: number;
  createdAt: string;
};

export type ListAuditoriumsQuery = z.infer<typeof listAuditoriumsQuerySchema>;
export type CreateAuditoriumBody = z.infer<typeof createAuditoriumBodySchema>;
export type UpdateAuditoriumBody = z.infer<typeof updateAuditoriumBodySchema>;
