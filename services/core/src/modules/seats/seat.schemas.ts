import { z } from 'zod';

export const seatTypeSchema = z.enum(['regular', 'vip', 'couple']);

export const auditoriumIdParamSchema = z.object({
  auditoriumId: z.uuid(),
});

export const seatIdParamSchema = z.object({
  seatId: z.uuid(),
});

export const listSeatsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  rowNo: z.coerce.number().int().min(1).optional(),
  colNo: z.coerce.number().int().min(1).optional(),
  type: seatTypeSchema.optional(),
  sortBy: z.enum(['rowNo', 'colNo', 'createdAt']).default('rowNo'),
  sortOrder: z.enum(['asc', 'desc']).default('asc'),
});

export const createSeatBodySchema = z
  .object({
    rowNo: z.number().int().min(1).max(100),
    colNo: z.number().int().min(1).max(100),
    type: seatTypeSchema,
  })
  .strict();

export const updateSeatBodySchema = z
  .object({
    rowNo: z.number().int().min(1).max(100).optional(),
    colNo: z.number().int().min(1).max(100).optional(),
    type: seatTypeSchema.optional(),
  })
  .strict();

export const replaceSeatLayoutBodySchema = z
  .object({
    seats: z
      .array(
        z
          .object({
            rowNo: z.number().int().min(1).max(100),
            colNo: z.number().int().min(1).max(100),
            type: seatTypeSchema,
          })
          .strict(),
      )
      .min(1)
      .max(10000),
  })
  .strict();

export type SeatType = z.infer<typeof seatTypeSchema>;

export type SeatDto = {
  id: string;
  auditoriumId: string;
  rowNo: number;
  colNo: number;
  type: SeatType;
  createdAt: string;
};

export type SeatLayoutDto = {
  auditoriumId: string;
  width: number;
  height: number;
  seats: SeatDto[];
};

export type ListSeatsQuery = z.infer<typeof listSeatsQuerySchema>;
export type CreateSeatBody = z.infer<typeof createSeatBodySchema>;
export type UpdateSeatBody = z.infer<typeof updateSeatBodySchema>;
export type ReplaceSeatLayoutBody = z.infer<typeof replaceSeatLayoutBodySchema>;
