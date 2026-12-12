const showtimeFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export const ticketQrSeparator = ' | ';

export function seatLabel(row: number, column: number) {
  let letters = '';
  while (row > 0) {
    row -= 1;
    letters = String.fromCharCode(65 + (row % 26)) + letters;
    row = Math.floor(row / 26);
  }
  return `${letters}${column}`;
}

export type TicketQrDetails = {
  bookingCode: string;
  startsAt: string;
  endsAt?: string;
  seats: readonly { rowNo: number; colNo: number }[];
  cinemaName: string;
  auditoriumName: string | null;
};

export function formatTicketQr(ticket: TicketQrDetails, credential?: string) {
  const start = new Date(ticket.startsAt);
  const showtime = ticket.endsAt
    ? showtimeFormat.formatRange(start, new Date(ticket.endsAt))
    : showtimeFormat.format(start);
  const seats = ticket.seats.map(({ rowNo, colNo }) => seatLabel(rowNo, colNo)).join(', ');
  const fields = [ticket.bookingCode, showtime, seats, ticket.cinemaName, ticket.auditoriumName];
  if (credential) fields.push(credential);
  return fields
    .map((field) => field?.replace(/[\s|]+/g, ' ').trim() || '—')
    .join(ticketQrSeparator);
}
