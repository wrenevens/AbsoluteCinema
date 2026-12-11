import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { buildQuery, request } from '@/admin/api/http-client';
import { useAdminCatalog } from '@/admin/api/catalog-context';
import { DataTable } from '@/admin/components/data-table/data-table';
import { Button } from '@/admin/components/ui/button';
import { Card } from '@/admin/components/ui/card';
import { Input, Select } from '@/admin/components/ui/input';
import { PageHeader } from '@/admin/components/ui/page-header';
import { StatCard } from '@/admin/components/ui/stat-card';
import { formatCurrency, formatDate } from '@/admin/lib/format';
import { showtimeStatuses } from '@/admin/lib/showtimes';
import { PageShell } from '@/admin/templates';
import { CoreData } from './core-data';
import { OperationsTable, operationsPageSize, useOperationsFilters } from './operations-data';

const ranges = {
  today: 'Hôm nay',
  '7d': '7 ngày qua',
  '30d': '30 ngày qua',
  month: 'Tháng này',
  year: 'Năm nay',
  custom: 'Tùy chọn',
};
const formats = ['2D', '3D', 'IMAX'];
const numberFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const number = (value) => numberFormat.format(value);
const percent = (value) => `${number(value)}%`;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function ReportFilters({ filters, cinemaLocked, update }) {
  const { branches, movies } = useAdminCatalog();
  const [range, setRange] = useState(filters.range);
  const [error, setError] = useState('');

  function submit(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const from = range === 'custom' ? values.get('from') : '';
    const to = range === 'custom' ? values.get('to') : '';
    const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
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
    });
  }

  return (
    <Card className="mb-6 p-4">
      <form className="grid gap-3" onSubmit={submit}>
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
          {range === 'custom' && (
            <>
              <label className="grid gap-1 text-sm">
                Từ ngày
                <Input
                  name="from"
                  type="date"
                  required
                  defaultValue={filters.from}
                  className="h-10"
                />
              </label>
              <label className="grid gap-1 text-sm">
                Đến ngày
                <Input name="to" type="date" required defaultValue={filters.to} className="h-10" />
              </label>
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

const moneyColumns = [
  { key: 'gross', header: 'Tổng thu', align: 'right', cell: (row) => formatCurrency(row.gross) },
  {
    key: 'refunded',
    header: 'Đã hoàn',
    align: 'right',
    cell: (row) => formatCurrency(row.refunded),
  },
  {
    key: 'revenue',
    header: 'Doanh thu thuần',
    align: 'right',
    cell: (row) => formatCurrency(row.revenue),
  },
];
const recordColumns = [
  { key: 'date', header: 'Ngày chiếu', cell: (row) => formatDate(row.date) },
  { key: 'branch', header: 'Cụm rạp' },
  { key: 'movie', header: 'Phim' },
  { key: 'format', header: 'Định dạng' },
  {
    key: 'status',
    header: 'Trạng thái',
    cell: (row) => showtimeStatuses[row.status] ?? row.status,
  },
  { key: 'sold', header: 'Ghế đã bán', align: 'right', cell: (row) => number(row.sold) },
];
const groupOptions = {
  byBranch: 'Cụm rạp',
  byMovie: 'Phim',
  byFormat: 'Định dạng',
  byStatus: 'Trạng thái suất chiếu',
};

function ReportBreakdown({ data, revenue }) {
  const [group, setGroup] = useState('byBranch');
  if (revenue) {
    return (
      <section aria-label="Doanh thu theo thời gian">
        <h2 className="mb-3 font-semibold">Doanh thu theo thời gian</h2>
        <DataTable
          rows={data.timeSeries}
          rowKey={(row) => row.key}
          columns={[
            {
              key: 'label',
              header: 'Kỳ báo cáo',
              cell: (row) => (row.label.length === 10 ? formatDate(row.label) : row.label),
            },
            ...moneyColumns,
          ]}
        />
      </section>
    );
  }
  return (
    <section aria-label="Phân tích suất chiếu">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-semibold">Phân tích suất chiếu</h2>
        <label className="grid gap-1 text-sm">
          Nhóm theo
          <Select value={group} onChange={(event) => setGroup(event.target.value)}>
            {Object.entries(groupOptions).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <DataTable
        rows={data[group]}
        rowKey={(row) => row.key}
        columns={[
          {
            key: 'label',
            header: groupOptions[group],
            cell: (row) =>
              group === 'byStatus' ? (showtimeStatuses[row.label] ?? row.label) : row.label,
          },
          {
            key: 'showtimes',
            header: 'Suất chiếu',
            align: 'right',
            cell: (row) => number(row.showtimes),
          },
          {
            key: 'tickets',
            header: 'Vé đã phát hành',
            align: 'right',
            cell: (row) => number(row.tickets),
          },
          { key: 'sold', header: 'Ghế đã bán', align: 'right', cell: (row) => number(row.sold) },
          {
            key: 'occupancy',
            header: 'Tỷ lệ lấp đầy',
            align: 'right',
            cell: (row) => percent(row.occupancy),
          },
        ]}
      />
    </section>
  );
}

export function ReportsPage({ revenue = false }) {
  const { movies } = useAdminCatalog();
  const { cinema, cinemaLocked, page, params, update, setPage } = useOperationsFilters();
  const requestedRange = params.get('range');
  const range = Object.hasOwn(ranges, requestedRange) ? requestedRange : '30d';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const movie = params.get('movie');
  const format = params.get('format');
  const status = params.get('status');
  const filters = {
    range,
    branchId: cinema,
    movieId: movies.find(({ id }) => id === movie)?.id ?? '',
    format: formats.includes(format) ? format : '',
    status: Object.hasOwn(showtimeStatuses, status) ? status : '',
    from: range === 'custom' && datePattern.test(from) ? from : '',
    to: range === 'custom' && datePattern.test(to) ? to : '',
  };
  const queryString = buildQuery({ ...filters, page, limit: operationsPageSize });
  const query = useQuery({
    queryKey: ['admin', 'analytics', queryString],
    queryFn: ({ signal }) => request(`/reports/analytics${queryString}`, { signal }),
    enabled: range !== 'custom' || Boolean(filters.from && filters.to),
  });

  return (
    <PageShell>
      <PageHeader
        title={revenue ? 'Báo cáo doanh thu' : 'Báo cáo tổng hợp'}
        description="Dữ liệu theo ngày chiếu, giờ Việt Nam."
      />
      <ReportFilters
        key={buildQuery(filters)}
        filters={filters}
        cinemaLocked={cinemaLocked}
        update={update}
      />
      {query.isEnabled ? (
        <CoreData query={query}>
          {(data) => (
            <div className="grid gap-6">
              <p className="text-sm text-neutral-600">
                {formatDate(data.bounds.from)} – {formatDate(data.bounds.to)}
              </p>
              {data.totals.showtimes === 0 ? (
                <Card className="p-6 text-center text-sm text-neutral-600">
                  Không có suất chiếu phù hợp.
                </Card>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {revenue ? (
                      <>
                        <StatCard label="Tổng thu" value={formatCurrency(data.totals.gross)} />
                        <StatCard label="Đã hoàn" value={formatCurrency(data.totals.refunded)} />
                        <StatCard
                          label="Doanh thu thuần"
                          value={formatCurrency(data.totals.revenue)}
                        />
                      </>
                    ) : (
                      <>
                        <StatCard label="Suất chiếu" value={number(data.totals.showtimes)} />
                        <StatCard label="Ghế đã bán" value={number(data.totals.sold)} />
                        <StatCard label="Tỷ lệ lấp đầy" value={percent(data.totals.occupancy)} />
                      </>
                    )}
                  </div>
                  <ReportBreakdown data={data} revenue={revenue} />
                  <section aria-label="Chi tiết theo suất chiếu">
                    <h2 className="mb-3 font-semibold">Chi tiết theo suất chiếu</h2>
                    <OperationsTable
                      rows={data.records}
                      columns={revenue ? [...recordColumns, ...moneyColumns] : recordColumns}
                      total={data.totals.showtimes}
                      page={page}
                      onPageChange={setPage}
                    />
                  </section>
                </>
              )}
            </div>
          )}
        </CoreData>
      ) : (
        <p role="status" className="text-sm text-neutral-600">
          Chọn ngày bắt đầu và ngày kết thúc để xem báo cáo.
        </p>
      )}
    </PageShell>
  );
}
