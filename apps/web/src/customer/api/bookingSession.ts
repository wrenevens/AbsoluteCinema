import { withAccessToken, withOptionalAccessToken } from '../../features/auth/session';

function bookingSession() {
  const key = 'absolute-cinema:booking-session';
  const current = sessionStorage.getItem(key);
  if (current && /^[A-Za-z0-9_-]{43}$/.test(current)) return current;

  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const session = btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=$/, '');
  sessionStorage.setItem(key, session);
  return session;
}

export function withBookingSession<T>(
  request: (headers: Record<string, string>) => Promise<T>,
  guest?: boolean,
) {
  const headers = { 'X-Booking-Session': bookingSession() };
  if (guest) return request(headers);
  const authorize = guest === false ? withAccessToken : withOptionalAccessToken;
  return authorize((token) =>
    request(token ? { ...headers, Authorization: `Bearer ${token}` } : headers),
  );
}
