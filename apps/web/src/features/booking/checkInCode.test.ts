import { describe, expect, it } from 'vitest';
import { buildCheckInCode, parseCheckInCode } from './checkInCode';

const showtimeId = '12a18bb7-fde7-4437-a8d9-687166220a43';
const qrToken = 'a'.repeat(64);

describe('ticket check-in code', () => {
  it('reads the showtime and credential from a scanned owner ticket', () => {
    expect(parseCheckInCode(buildCheckInCode(showtimeId, qrToken), '')).toEqual({
      showtimeId,
      qrToken,
    });
  });

  it('accepts a raw QR token with an explicitly selected showtime', () => {
    expect(parseCheckInCode(` ${qrToken}\n`, showtimeId)).toEqual({ showtimeId, qrToken });
    expect(parseCheckInCode(qrToken, '')).toBeNull();
  });

  it('rejects public booking codes and invalid tokens', () => {
    expect(parseCheckInCode('ABSOLUTE CINEMA\n\nMã đặt vé: G123456789', showtimeId)).toBeNull();
    expect(parseCheckInCode(buildCheckInCode(showtimeId, 'x'.repeat(64)), showtimeId)).toBeNull();
  });
});
