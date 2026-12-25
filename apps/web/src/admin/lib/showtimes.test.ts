import { describe, expect, it } from 'vitest';
import {
  formatShowtimeInput,
  fromVietnamDateTime,
  nextShowtimeStatus,
  parseShowtimeInput,
  showtimeCollection,
  showtimeEndInput,
  showtimeSaveError,
  toVietnamDateTime,
} from './showtimes';

describe('admin showtime helpers', () => {
  it.each([
    ['2026-12-20T17:30:00.000Z', '2026-12-21T00:30'],
    ['2026-12-31T17:00:00.000Z', '2027-01-01T00:00'],
    ['2026-12-20T02:05:00.000Z', '2026-12-20T09:05'],
  ])('round-trips %s through Vietnam local time', (instant, local) => {
    expect(toVietnamDateTime(instant)).toBe(local);
    expect(fromVietnamDateTime(local)).toBe(instant);
  });

  it.each([
    ['2026-12-22T16:10:00.000Z', '22/12/2026 23:10'],
    ['2026-12-22T17:10:00.000Z', '23/12/2026 00:10'],
  ])('displays %s in day-first, 24-hour format', (instant, display) => {
    expect(formatShowtimeInput(toVietnamDateTime(instant))).toBe(display);
    expect(fromVietnamDateTime(parseShowtimeInput(display))).toBe(instant);
  });

  it('does not treat an AM/PM suffix as a 24-hour value', () => {
    expect(parseShowtimeInput('22/12/2026 11:10 PM')).toBe('');
  });

  it('adds the movie runtime across midnight in Vietnam', () => {
    expect(showtimeEndInput('2026-12-31T23:10', 105)).toBe('01/01/2027 00:55');
  });

  it.each([
    ['draft', 'scheduled'],
    ['scheduled', 'on_sale'],
    ['on_sale', 'started'],
    ['started', 'completed'],
  ] as const)('transitions from %s to %s', (status, next) => {
    expect(nextShowtimeStatus[status]).toBe(next);
  });

  it('offers no transition for completed or cancelled showtimes', () => {
    expect(nextShowtimeStatus).not.toHaveProperty('completed');
    expect(nextShowtimeStatus).not.toHaveProperty('cancelled');
  });

  it('encodes the cinema ID as a single URL segment', () => {
    expect(showtimeCollection('cinema/A')).toBe('/cinemas/cinema%2FA/showtimes');
  });

  it('shows a localized overlap error', () => {
    expect(showtimeSaveError({ code: 'SHOWTIME_OVERLAP', message: 'Conflict' })).toBe(
      'Phòng đã có suất chiếu trùng thời gian này.',
    );
  });
});
