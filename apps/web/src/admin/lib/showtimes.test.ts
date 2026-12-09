import { describe, expect, it } from 'vitest';
import { fromVietnamDateTime, toVietnamDateTime } from './showtimes';

describe('admin showtime form time zone', () => {
  it('uses the local calendar date across UTC midnight', () => {
    expect(toVietnamDateTime('2026-12-20T17:30:00.000Z')).toBe('2026-12-21T00:30');
    expect(fromVietnamDateTime('2026-12-21T00:30')).toBe('2026-12-20T17:30:00.000Z');
  });
});
