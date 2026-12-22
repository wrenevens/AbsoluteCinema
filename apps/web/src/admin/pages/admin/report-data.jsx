import { FormField } from '@/admin/components/forms/form-field';
import { VietnamDateInput } from '@/admin/components/forms/vietnam-date-input';
import { isCalendarDate, parseVietnamDate } from '@/lib/format';
import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { buildQuery, request } from '@/admin/api/http-client';
import { useAdminCatalog } from '@/admin/api/catalog-context';
import { Button } from '@/admin/components/ui/button';
import { Card } from '@/admin/components/ui/card';
import { Select } from '@/admin/components/ui/input';
import { showtimeStatuses } from '@/admin/lib/showtimes';
import { operationsPageSize, useOperationsFilters } from './operations-data';

const ranges = {
  today: 'Hôm nay',
  '7d': '7 ngày qua',
  '30d': '30 ngày qua',
  month: 'Tháng này',
  year: 'Năm nay',
  custom: 'Tùy chọn',
};
const formats = ['2D', '3D', 'IMAX'];
const granularities = {
  auto: 'Tự động',
  day: 'Ngày',
  week: 'Tuần',
  month: 'Tháng',
};
function daysInRange(from, to) {
  return (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
}

export function isWeeklyReport({ from, to }, granularity = 'auto') {
  if (granularity !== 'auto') return granularity === 'week';
  const days = daysInRange(from, to);
  return days > 31 && days <= 120;
}

export function ReportFilters({ filters, cinemaLocked, update, showGranularity = false }) {
  const dateId = useId();
  const { branches, movies } = useAdminCatalog();
  const [range, setRange] = useState(filters.range);
  const [error, setError] = useState('');

  function submit(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const from = range === 'custom' ? parseVietnamDate(String(values.get('from') ?? '')) : '';
    const to = range === 'custom' ? parseVietnamDate(String(values.get('to') ?? '')) : '';
    if (range === 'custom' && (!from || !to)) {
      setError('Nhập ngày bắt đầu và ngày kết thúc hợp lệ theo dd/MM/yyyy.');
      return;
    }
    const days = daysInRange(from, to);
    if (range === 'custom' && !(days >= 1 && days <= 366)) {
      setError(
        'Chọn khoảng thời gian từ 1 đến 366 ngày. Ngày kết thúc phải từ ngày bắt đầu trở đi.',
      );
      return;
    }
    setError('');
    update({
      cinema: cinemaLocked ? '' : values.get('cinema'),
      range,
      from,
      to,
      movie: values.get('movie'),
      format: values.get('format'),
      status: values.get('status'),
      ...(showGranularity ? { granularity: values.get('granularity') } : {}),
    });
  }

  return (
    <Card className="mb-6 p-4">
      <form className="grid gap-3" onSubmit={submit} noValidate>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="grid gap-1 text-sm">
            Khoảng thời gian
            <Select
              value={range}
              onChange={(event) => {
                setRange(event.target.value);
                setError('');
              }}
            >
              {Object.entries(ranges).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </label>
          <label className="grid gap-1 text-sm">
            Cụm rạp
            <Select name="cinema" defaultValue={filters.branchId} disabled={cinemaLocked}>
              <option value="">Tất cả cụm rạp</option>
              {branches.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          </label>
          <label className="grid min-w-0 gap-1 text-sm">
            Phim
            <Select name="movie" defaultValue={filters.movieId}>
              <option value="">Tất cả phim</option>
              {movies.map(({ id, title }) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </Select>
          </label>
          <label className="grid gap-1 text-sm">
            Định dạng
            <Select name="format" defaultValue={filters.format}>
              <option value="">Tất cả định dạng</option>
              {formats.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </Select>
          </label>
          <label className="grid gap-1 text-sm">
            Trạng thái suất chiếu
            <Select name="status" defaultValue={filters.status}>
              <option value="">Tất cả trạng thái</option>
              {Object.entries(showtimeStatuses).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </label>
          {showGranularity && (
            <label className="grid gap-1 text-sm">
              Đơn vị thời gian
              <Select name="granularity" defaultValue={filters.granularity}>
                {Object.entries(granularities).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </label>
          )}
          {range === 'custom' && (
            <>
              <FormField label="Từ ngày" htmlFor={`${dateId}-from`} required>
                <VietnamDateInput
                  name="from"
                  pickerLabel="Chọn ngày bắt đầu"
                  required
                  defaultValue={filters.from}
                  className="h-10"
                />
              </FormField>
              <FormField label="Đến ngày" htmlFor={`${dateId}-to`} required>
                <VietnamDateInput
                  name="to"
                  pickerLabel="Chọn ngày kết thúc"
                  required
                  defaultValue={filters.to}
                  className="h-10"
                />
              </FormField>
            </>
          )}
          <Button type="submit" className="self-end justify-self-start">
            Áp dụng
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        )}
      </form>
    </Card>
  );
}

export const reportGroups = {
  byBranch: 'Cụm rạp',
  byMovie: 'Phim',
  byFormat: 'Định dạng',
  byStatus: 'Trạng thái suất chiếu',
};

export function useAnalyticsReport({ limit = operationsPageSize, showGranularity = false } = {}) {
  const { movies } = useAdminCatalog();
  const { cinema, cinemaLocked, page, params, update, setPage } = useOperationsFilters();
  const requestedRange = params.get('range');
  const range = Object.hasOwn(ranges, requestedRange) ? requestedRange : '30d';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const movie = params.get('movie');
  const format = params.get('format');
  const status = params.get('status');
  const requestedGranularity = params.get('granularity');
  const filters = {
    range,
    branchId: cinema,
    movieId: movies.find(({ id }) => id === movie)?.id ?? '',
    format: formats.includes(format) ? format : '',
    status: Object.hasOwn(showtimeStatuses, status) ? status : '',
    from: range === 'custom' && isCalendarDate(from) ? from : '',
    to: range === 'custom' && isCalendarDate(to) ? to : '',
  };
  if (showGranularity) {
    filters.granularity = Object.hasOwn(granularities, requestedGranularity)
      ? requestedGranularity
      : 'auto';
  }
  const queryString = buildQuery({ ...filters, page: showGranularity ? 1 : page, limit });
  const query = useQuery({
    queryKey: ['admin', 'analytics', queryString],
    queryFn: ({ signal }) => request(`/reports/analytics${queryString}`, { signal }),
    enabled: range !== 'custom' || Boolean(filters.from && filters.to),
  });

  return { filters, cinemaLocked, page, update, setPage, query, filterKey: buildQuery(filters) };
}
