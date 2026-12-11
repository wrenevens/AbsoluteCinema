import { describe, expect, it } from 'vitest';
import {
  checkoutSchema,
  holdSchema,
  lookupSchema,
} from '../src/modules/bookings/booking.schemas.js';

const seatId = '00000000-0000-4000-8000-000000000001';
const showtimeId = '00000000-0000-4000-8000-000000000002';
const input = {
  showtimeId,
  seatIds: [seatId],
  contactName: 'Khách mua vé',
  contactEmail: '  CUSTOMER@example.test  ',
  contactPhone: '+84 912-345-678',
};

describe('booking schemas', () => {
  it('normalizes contact email and phone for checkout and guest lookup', () => {
    expect(checkoutSchema.parse(input)).toMatchObject({
      contactEmail: 'customer@example.test',
      contactPhone: '84912345678',
      combos: [],
    });
    expect(
      lookupSchema.parse({
        code: ' abcd234567 ',
        contactEmail: input.contactEmail,
        contactPhone: input.contactPhone,
      }),
    ).toEqual({
      code: 'ABCD234567',
      contactEmail: 'customer@example.test',
      contactPhone: '84912345678',
    });
  });

  it.each([
    { showtimeId: 'invalid' },
    { seatIds: [] },
    { seatIds: [seatId, seatId] },
    { contactName: '  ' },
    { contactEmail: 'not-an-email' },
    { contactPhone: '1234' },
    { combos: [{ comboId: seatId, quantity: 21 }] },
    {
      combos: [
        { comboId: seatId, quantity: 1 },
        { comboId: seatId, quantity: 2 },
      ],
    },
    { totalAmount: 1 },
  ])('rejects invalid or client-controlled checkout fields (%j)', (fields) => {
    expect(checkoutSchema.safeParse({ ...input, ...fields }).success).toBe(false);
  });

  it('limits a seat hold to eight seats', () => {
    const seatIds = Array.from(
      { length: 9 },
      (_, index) => `00000000-0000-4000-8000-00000000000${index}`,
    );
    expect(holdSchema.safeParse({ seatIds: seatIds.slice(0, 8) }).success).toBe(true);
    expect(holdSchema.safeParse({ seatIds }).success).toBe(false);
  });
});
