export { formatCurrency, formatDate, formatReportPeriod, formatTime } from '@/lib/format';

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
