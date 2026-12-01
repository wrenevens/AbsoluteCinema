import { z } from 'zod';

export const seatTypeParamSchema = z.object({
  seatType: z.enum(['regular', 'vip', 'couple']),
});

export const updateSeatPriceBodySchema = z
  .object({
    price: z.number().int().min(0),
  })
  .strict();

export type SeatPriceDto = {
  seatType: 'regular' | 'vip' | 'couple';
  price: number;
};

export type UpdateSeatPriceBody = z.infer<typeof updateSeatPriceBodySchema>;
