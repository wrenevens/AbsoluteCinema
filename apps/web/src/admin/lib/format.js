const dateFormatter = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
});

const timeFormatter = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Asia/Ho_Chi_Minh',
});

const currencyFormatter = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

export function formatDate(value) {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? dateFormatter.format(date) : '—';
}

export function formatTime(value) {
  return timeFormatter.format(new Date(value));
}

export function formatCurrency(value) {
  return currencyFormatter.format(value);
}

/** Rút gọn số tiền cho trục biểu đồ: 1,2 tỷ / 48 triệu / 750 nghìn. */
export function formatCompactVnd(value) {
  const absolute = Math.abs(value);
  if (absolute >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tỷ`;
  }
  if (absolute >= 1_000_000) {
    return `${Math.round(value / 1_000_000).toLocaleString('vi-VN')} triệu`;
  }
  if (absolute >= 1_000) {
    return `${Math.round(value / 1_000).toLocaleString('vi-VN')} nghìn`;
  }
  return String(Math.round(value));
}
