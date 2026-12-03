import { z } from 'zod';

export const seatPriceFormatSchema = z.enum(['2D', '3D', 'IMAX']);
export const seatPriceTypeSchema = z.enum(['regular', 'vip', 'couple']);

export const seatPriceParamSchema = z.object({
  format: seatPriceFormatSchema,
  seatType: seatPriceTypeSchema,
});

export const updateSeatPriceBodySchema = z
  .object({
    price: z.number().int().min(0),
  })
  .strict();

export type SeatPriceDto = {
  format: z.infer<typeof seatPriceFormatSchema>;
  seatType: z.infer<typeof seatPriceTypeSchema>;
  price: number;
};

export type UpdateSeatPriceBody = z.infer<typeof updateSeatPriceBodySchema>;
