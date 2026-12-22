import { expect, it } from 'vitest';
import { formatDate, formatReportPeriod, parseVietnamDate } from './format';

it('keeps a calendar date in ISO form when submitted and Vietnamese form when displayed', () => {
  expect(parseVietnamDate(' 29/02/2024 ')).toBe('2024-02-29');
  expect(formatDate('2024-02-29')).toBe('29/02/2024');
  expect(formatDate('0001-01-01')).toBe('01/01/0001');
  expect(formatDate('2026-12-21T18:00:00Z')).toBe('22/12/2026');
});

it.each(['29/02/2025', '31/04/2026', '01/01/0000', '2026/12/22'])('rejects %s', (value) => {
  expect(parseVietnamDate(value)).toBe('');
});

it('formats report days, weeks and months consistently', () => {
  expect(formatReportPeriod('2026-12-22')).toBe('22/12/2026');
  expect(formatReportPeriod('2026-12-21', true)).toBe('Tuần từ 21/12/2026');
  expect(formatReportPeriod('2026-12')).toBe('12/2026');
  expect(formatReportPeriod('2026-13')).toBe('—');
});
