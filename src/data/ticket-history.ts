import type { PaymentTicket } from './payment';
import { seatTypes } from './seats';

interface TicketPurchase {
  code: string;
  title: string;
  poster: string;
  age: string;
  purchasedAt: string;
  total: number;
}

const storageKey = 'absolute-cinema.ticket-history';
const purchaseDate = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Ho_Chi_Minh',
});

const sampleTickets = [
  { purchasedAt: '2026-11-18T19:25:00+07:00', total: seatTypes.vip.price },
  { purchasedAt: '2026-11-16T12:10:00+07:00', total: seatTypes.regular.price * 2 },
  { purchasedAt: '2026-11-15T18:40:00+07:00', total: seatTypes.regular.price },
].map((ticket, index): TicketPurchase => ({
  ...ticket,
  code: `demo-mai-${index + 1}`,
  title: 'Mai',
  poster: '/images/demo/mai.png',
  age: '18+',
}));

let purchases: TicketPurchase[] | undefined;

function isTicketPurchase(value: unknown): value is TicketPurchase {
  if (!value || typeof value !== 'object') return false;
  const ticket = value as Partial<TicketPurchase>;
  return (
    typeof ticket.code === 'string' &&
    typeof ticket.title === 'string' &&
    typeof ticket.poster === 'string' &&
    typeof ticket.age === 'string' &&
    typeof ticket.purchasedAt === 'string' &&
    Number.isFinite(Date.parse(ticket.purchasedAt)) &&
    typeof ticket.total === 'number' &&
    Number.isFinite(ticket.total)
  );
}

function getPurchases() {
  if (!purchases) {
    try {
      const stored: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? '[]');
      purchases = Array.isArray(stored) ? stored.filter(isTicketPurchase) : [];
    } catch {
      purchases = [];
    }
  }
  return purchases;
}

export function recordTicketPurchase(ticket: PaymentTicket, age: string) {
  const previous = getPurchases();
  if (previous.some(({ code }) => code === ticket.code)) return;

  purchases = [
    {
      code: ticket.code,
      ...ticket.movie,
      age,
      purchasedAt: new Date().toISOString(),
      total: ticket.total,
    },
    ...previous,
  ];

  try {
    sessionStorage.setItem(storageKey, JSON.stringify(purchases));
  } catch {
    // Purchases remain available in memory when storage is unavailable.
  }
}

export function getTicketHistory() {
  return [...getPurchases(), ...sampleTickets];
}

export function formatPurchaseDate(isoDate: string) {
  return purchaseDate.format(new Date(isoDate));
}
