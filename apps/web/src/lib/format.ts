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

const calendarDatePattern = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

export function isCalendarDate(value: string | null): value is string {
  if (!value || !calendarDatePattern.test(value) || value.startsWith('0000')) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseVietnamDate(value: string): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return '';
  const [, day, month, year] = match;
  const date = `${year}-${month}-${day}`;
  return isCalendarDate(date) ? date : '';
}

export function formatReportPeriod(value: string, weekly = false): string {
  const month = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value);
  if (month) return `${month[2]}/${month[1]}`;
  if (!isCalendarDate(value)) return '—';
  const date = formatDate(value);
  return weekly ? `Tuần từ ${date}` : date;
}

export function formatDate(value: string | number | Date | null | undefined) {
  if (typeof value === 'string' && calendarDatePattern.test(value)) {
    return isCalendarDate(value) ? value.split('-').reverse().join('/') : '—';
  }
  const date = value == null || value === '' ? undefined : new Date(value);
  return date && Number.isFinite(date.getTime()) ? dates.format(date) : '—';
}

export function formatTime(value: string | number | Date) {
  return times.format(new Date(value));
}

export function formatCurrency(value: number) {
  return currency.format(value);
}
