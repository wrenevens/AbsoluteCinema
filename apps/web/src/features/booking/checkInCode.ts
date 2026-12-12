const uuid = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const tokenPattern = /^[0-9a-f]{64}$/;
const ticketPattern = new RegExp(`^abscinema:check-in:(${uuid}):([0-9a-f]{64})$`);
const showtimePattern = new RegExp(`^${uuid}$`);

export function buildCheckInCode(showtimeId: string, qrToken: string) {
  return `abscinema:check-in:${showtimeId}:${qrToken}`;
}

export function parseCheckInCode(value: string, selectedShowtimeId: string) {
  const code = value.trim().split(' | Mã soát vé: ').at(-1) ?? '';
  const ticket = ticketPattern.exec(code);
  if (ticket) return { showtimeId: ticket[1], qrToken: ticket[2] };
  if (tokenPattern.test(code) && showtimePattern.test(selectedShowtimeId)) {
    return { showtimeId: selectedShowtimeId, qrToken: code };
  }
  return null;
}
