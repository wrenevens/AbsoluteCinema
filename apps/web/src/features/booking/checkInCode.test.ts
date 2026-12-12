import { describe, expect, it } from 'vitest';
import { buildCheckInCode, parseCheckInCode } from './checkInCode';

const showtimeId = '12a18bb7-fde7-4437-a8d9-687166220a43';
const qrToken = 'a'.repeat(64);

describe('ticket check-in code', () => {
  it('accepts the previous QR format with an embedded showtime', () => {
    expect(parseCheckInCode(buildCheckInCode(showtimeId, qrToken), '')).toEqual({
      showtimeId,
      qrToken,
    });
  });

  it('accepts a raw QR token with an explicitly selected showtime', () => {
    expect(parseCheckInCode(` ${qrToken}\n`, showtimeId)).toEqual({ showtimeId, qrToken });
    expect(parseCheckInCode(qrToken, '')).toBeNull();
  });

  it('uses the selected showtime when scanning a QR from an email', () => {
    const code = `G123456789 | 19:00–21:00 06/12/2026 | A2 | Central | Room 1 | ${qrToken}`;
    expect(parseCheckInCode(code, showtimeId)).toEqual({ showtimeId, qrToken });
    expect(parseCheckInCode(code, '')).toBeNull();
  });

  it('accepts the labeled QR format used before the compact layout', () => {
    const code = [
      'Mã vé: G123456789',
      'Giờ chiếu: 19:00',
      'Chỗ ngồi: Hàng 1, ghế 2',
      'Rạp: Central',
      'Phòng chiếu: Room 1',
      `Mã soát vé: ${qrToken}`,
    ].join(' | ');
    expect(parseCheckInCode(code, showtimeId)).toEqual({ showtimeId, qrToken });
    const ownerCode = code.replace(qrToken, buildCheckInCode(showtimeId, qrToken));
    expect(parseCheckInCode(ownerCode, '')).toEqual({ showtimeId, qrToken });
  });

  it('rejects public booking codes and invalid tokens', () => {
    expect(parseCheckInCode('ABSOLUTE CINEMA\n\nMã đặt vé: G123456789', showtimeId)).toBeNull();
    expect(parseCheckInCode(buildCheckInCode(showtimeId, 'x'.repeat(64)), showtimeId)).toBeNull();
  });
});
