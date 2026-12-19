import { z } from 'zod';

export const showtimeIdSchema = z.object({ showtimeId: z.uuid() });
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const localDate = z.iso.date().refine((date) => !date.startsWith('0000'));
export const showtimeFilterSchema = z
  .strictObject({
    cinemaId: z.uuid().optional(),
    city: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .refine((city) => !city.includes('\0'))
      .optional(),
    format: z.enum(['2D', '3D', 'IMAX']).optional(),
    from: localDate.optional(),
    to: localDate.optional(),
    timeFrom: clockTime.optional(),
    timeTo: clockTime.optional(),
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    path: ['to'],
    message: 'End date must be on or after the start date.',
  })
  .refine((query) => !query.timeFrom || !query.timeTo || query.timeFrom <= query.timeTo, {
    path: ['timeTo'],
    message: 'End time must be at or after the start time.',
  });
export type ShowtimeFilters = z.infer<typeof showtimeFilterSchema>;
export const showtimeQuerySchema = showtimeFilterSchema.safeExtend({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  movieId: z.uuid().optional(),
  historyDate: localDate.optional(),
});
export type ShowtimeQuery = z.infer<typeof showtimeQuerySchema>;

export const showtimeScheduleSchema = z
  .strictObject({
    auditoriumId: z.uuid(),
    movieId: z.uuid(),
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }),
    format: z.enum(['2D', '3D', 'IMAX']),
  })
  .refine(({ startsAt, endsAt }) => Date.parse(endsAt) > Date.parse(startsAt), {
    path: ['endsAt'],
    message: 'End time must be after start time.',
  });

export const showtimeTransitionSchema = z.strictObject({
  status: z.enum(['scheduled', 'on_sale', 'started', 'completed', 'cancelled']),
});
export type ShowtimeSchedule = z.infer<typeof showtimeScheduleSchema>;
export type ShowtimeTransition = z.infer<typeof showtimeTransitionSchema>['status'];
