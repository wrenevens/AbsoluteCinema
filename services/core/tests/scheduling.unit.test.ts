import { describe, expect, it } from 'vitest';
import {
  seatPriceParamSchema,
  updateSeatPriceBodySchema,
} from '../src/modules/seat-prices/seat-price.schemas.js';
import {
  createSeatBodySchema,
  listSeatsQuerySchema,
  replaceSeatLayoutBodySchema,
  updateSeatBodySchema,
} from '../src/modules/seats/seat.schemas.js';
import {
  showtimeQuerySchema,
  showtimeScheduleSchema,
  showtimeTransitionSchema,
} from '../src/modules/showtimes/showtime.schemas.js';
import { checkInBody, checkInParams } from '../src/modules/tickets/check-in.router.js';

const firstId = '00000000-0000-4000-8000-000000000001';
const secondId = '00000000-0000-4000-8000-000000000002';

describe('Seat prices unit', () => {
  it('accepts an IMAX couple-seat price key', () => {
    const key = { format: 'IMAX', seatType: 'couple' };
    expect(seatPriceParamSchema.parse(key)).toEqual(key);
  });

  it.each([
    [{ format: '4DX', seatType: 'regular' }, 'format'],
    [{ format: '2D', seatType: 'premium' }, 'seatType'],
  ] as const)('rejects an unsupported key %j', (key, field) => {
    expect(seatPriceParamSchema.safeParse(key).error?.issues[0]?.path).toEqual([field]);
  });

  it('allows free seats', () => {
    expect(updateSeatPriceBodySchema.parse({ price: 0 })).toEqual({ price: 0 });
  });

  it.each([
    ['negative', -1],
    ['fractional', 100.5],
    ['string', '100000'],
  ])('rejects a %s price', (_label, price) => {
    expect(updateSeatPriceBodySchema.safeParse({ price }).error?.issues[0]?.path).toEqual([
      'price',
    ]);
  });

  it('rejects unsupported currency overrides', () => {
    expect(
      updateSeatPriceBodySchema.safeParse({ price: 100, currency: 'USD' }).error?.issues[0]?.code,
    ).toBe('unrecognized_keys');
  });
});

describe('Seats unit', () => {
  const seat = { rowNo: 1, colNo: 100, type: 'vip' };

  it('accepts inclusive coordinate bounds', () => {
    expect(createSeatBodySchema.parse(seat)).toEqual(seat);
  });

  it.each([
    ['rowNo', 0],
    ['colNo', 101],
    ['rowNo', 1.5],
    ['type', 'premium'],
  ] as const)('rejects invalid %s (%s) when creating a seat', (field, value) => {
    expect(
      createSeatBodySchema.safeParse({ ...seat, [field]: value }).error?.issues[0]?.path,
    ).toEqual([field]);
  });

  it('allows updating only the seat type', () => {
    expect(updateSeatBodySchema.parse({ type: 'couple' })).toEqual({ type: 'couple' });
  });

  it('requires at least one seat in a replacement layout', () => {
    expect(replaceSeatLayoutBodySchema.safeParse({ seats: [] }).error?.issues[0]?.path).toEqual([
      'seats',
    ]);
  });

  it('coerces coordinate filters and defaults to ascending row order', () => {
    expect(listSeatsQuerySchema.parse({ rowNo: '2', colNo: '3', type: 'vip' })).toEqual({
      page: 1,
      limit: 20,
      rowNo: 2,
      colNo: 3,
      type: 'vip',
      sortBy: 'rowNo',
      sortOrder: 'asc',
    });
  });
});

describe('Showtimes unit', () => {
  const schedule = {
    auditoriumId: firstId,
    movieId: secondId,
    format: 'IMAX',
    startsAt: '2026-12-25T20:00:00+07:00',
    endsAt: '2026-12-25T15:00:00Z',
  };

  it('accepts timestamps with different offsets in chronological order', () => {
    expect(showtimeScheduleSchema.parse(schedule)).toEqual(schedule);
  });

  it('rejects an end timestamp representing the same instant as the start', () => {
    expect(
      showtimeScheduleSchema.safeParse({ ...schedule, endsAt: '2026-12-25T13:00:00Z' }).error
        ?.issues[0]?.path,
    ).toEqual(['endsAt']);
  });

  it.each([
    [{ from: '2026-12-25', to: '2026-12-24' }, 'to'],
    [{ timeFrom: '20:30', timeTo: '20:29' }, 'timeTo'],
    [{ timeFrom: '24:00' }, 'timeFrom'],
    [{ from: '2026-02-29' }, 'from'],
  ] as const)('rejects invalid schedule filters %j', (query, field) => {
    expect(showtimeQuerySchema.safeParse(query).error?.issues[0]?.path).toEqual([field]);
  });

  it('allows moving a showtime to on-sale', () => {
    expect(showtimeTransitionSchema.parse({ status: 'on_sale' })).toEqual({ status: 'on_sale' });
  });

  it('rejects draft as an explicit transition target', () => {
    expect(showtimeTransitionSchema.safeParse({ status: 'draft' }).error?.issues[0]?.path).toEqual([
      'status',
    ]);
  });
});

describe('Tickets unit', () => {
  const qrToken = 'ab'.repeat(32);

  it('accepts the lowercase hexadecimal QR token', () => {
    expect(checkInBody.parse({ qrToken })).toEqual({ qrToken });
  });

  it.each([
    ['too short', qrToken.slice(1)],
    ['too long', qrToken + 'a'],
    ['uppercase', qrToken.toUpperCase()],
    ['nonhexadecimal', 'g' + qrToken.slice(1)],
  ])('rejects a %s token', (_label, token) => {
    expect(checkInBody.safeParse({ qrToken: token }).error?.issues[0]?.path).toEqual(['qrToken']);
  });

  it('rejects an attempt to override the check-in status in the body', () => {
    expect(checkInBody.safeParse({ qrToken, status: 'paid' }).error?.issues[0]?.code).toBe(
      'unrecognized_keys',
    );
  });

  it.each([['cinemaId'], ['showtimeId']] as const)('requires a valid %s in the route', (field) => {
    const params = { cinemaId: firstId, showtimeId: secondId, [field]: 'invalid' };
    expect(checkInParams.safeParse(params).error?.issues[0]?.path).toEqual([field]);
  });
});
