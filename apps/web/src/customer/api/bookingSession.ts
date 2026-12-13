import { withAccessToken, withOptionalAccessToken } from '../../features/auth/session';

const sessionPattern = /^[A-Za-z0-9_-]{43}$/;

export function legacyBookingSession() {
  const value = sessionStorage.getItem('absolute-cinema:booking-session');
  return value && sessionPattern.test(value) ? value : undefined;
}

function readBookingCookie(cookieName: string) {
  const prefix = `${cookieName}=`;
  const value = document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
  return value && sessionPattern.test(value) ? value : undefined;
}

function generateBookingSession() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=$/, '');
}

function initializeBookingCookie(cookieName: string, secure: boolean) {
  const current = readBookingCookie(cookieName);
  if (current) return current;

  const value = legacyBookingSession() ?? generateBookingSession();
  document.cookie = `${cookieName}=${value}; Path=/; SameSite=Strict${secure ? '; Secure' : ''}`;
  const saved = readBookingCookie(cookieName);
  if (!saved) throw new Error('Booking requires cookies.');
  return saved;
}

async function bookingSession() {
  const secure = window.location.protocol === 'https:';
  const cookieName = `${secure ? '__Host-' : ''}absolute-cinema-booking-session`;
  const current = readBookingCookie(cookieName);
  if (current) return current;

  // Serialize cookie creation when two tabs open the seat map together.
  const initialize = () => initializeBookingCookie(cookieName, secure);
  return navigator.locks ? navigator.locks.request(cookieName, initialize) : initialize();
}

export async function withBookingSession<T>(
  request: (headers: Record<string, string>) => Promise<T>,
  guest?: boolean,
) {
  const headers = { 'X-Booking-Session': await bookingSession() };
  if (guest) return request(headers);
  const authorize = guest === false ? withAccessToken : withOptionalAccessToken;
  return authorize((token) =>
    request(token ? { ...headers, Authorization: `Bearer ${token}` } : headers),
  );
}
