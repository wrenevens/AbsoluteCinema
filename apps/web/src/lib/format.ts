const timeZone = 'Asia/Ho_Chi_Minh';
const dates = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone,
});
const times = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone,
});
const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

export function formatDate(value: string | number | Date | null | undefined) {
  const date = value == null || value === '' ? undefined : new Date(value);
  return date && Number.isFinite(date.getTime()) ? dates.format(date) : '—';
}

export function formatTime(value: string | number | Date) {
  return times.format(new Date(value));
}

export function formatCurrency(value: number) {
  return currency.format(value);
}
