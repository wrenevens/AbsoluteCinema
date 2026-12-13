import { ticketQrSeparator } from './ticket-format.js';

const uuid = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const tokenPattern = /^[0-9a-f]{64}$/;
const legacyPattern = new RegExp(`^abscinema:check-in:(${uuid}):([0-9a-f]{64})$`);
const showtimePattern = new RegExp(`^${uuid}$`);
const compactPattern = /^AC1:([A-Za-z0-9_-]{22}):([A-Za-z0-9_-]{43})$/;

function encodeHex(hex: string) {
  const bytes = [];
  for (let index = 0; index < hex.length; index += 2) {
    bytes.push(Number.parseInt(hex.slice(index, index + 2), 16));
  }
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}

function decodeHex(encoded: string) {
  const bytes = atob(encoded.replaceAll('-', '+').replaceAll('_', '/'));
  return Array.from(bytes, (byte) => byte.charCodeAt(0).toString(16).padStart(2, '0')).join('');
}

export function buildCheckInCode(showtimeId: string, qrToken: string) {
  const normalizedId = showtimeId.toLowerCase();
  if (!showtimePattern.test(normalizedId) || !tokenPattern.test(qrToken)) {
    throw new TypeError('Invalid ticket check-in data.');
  }
  return `AC1:${encodeHex(normalizedId.replaceAll('-', ''))}:${encodeHex(qrToken)}`;
}

export function parseCheckInCode(value: string, selectedShowtimeId: string) {
  const text = value.trim();
  const fields = text.split(ticketQrSeparator);
  const code = fields.length === 6 ? fields[5].replace(/^Mã soát vé: /, '') : text;
  const compact = compactPattern.exec(code);
  if (compact) {
    const [, encodedShowtime, encodedToken] = compact;
    const id = decodeHex(encodedShowtime);
    const qrToken = decodeHex(encodedToken);
    // A round trip rejects nonzero padding bits in the final Base64URL character.
    if (encodeHex(id) !== encodedShowtime || encodeHex(qrToken) !== encodedToken) return null;
    const showtimeId = [
      id.slice(0, 8),
      id.slice(8, 12),
      id.slice(12, 16),
      id.slice(16, 20),
      id.slice(20),
    ].join('-');
    return { showtimeId, qrToken };
  }
  const ticket = legacyPattern.exec(code);
  if (ticket) return { showtimeId: ticket[1], qrToken: ticket[2] };
  if (tokenPattern.test(code) && showtimePattern.test(selectedShowtimeId)) {
    return { showtimeId: selectedShowtimeId, qrToken: code };
  }
  return null;
}
