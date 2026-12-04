import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowRight,
  CalendarDays,
  CreditCard,
  Receipt,
  ScanLine,
  Ticket,
  TrendingUp,
  Users,
} from 'lucide-react';
import { PermissionGate, useAuth } from '@/admin/app/auth-context';
import { PERMISSIONS } from '@/admin/app/permissions';
import {
  buildPieColorMap,
  ComparisonChart,
  MAXIMUM_ELEMENTS_IN_BAR_CHART,
  PieLegend,
} from '@/admin/components/charts/comparison-chart';
import { Button } from '@/admin/components/ui/button';
import { Card } from '@/admin/components/ui/card';
import { PageHeader } from '@/admin/components/ui/page-header';
import { Select } from '@/admin/components/ui/input';
import { StatCard } from '@/admin/components/ui/stat-card';
import { StatusBadge, statusLabel } from '@/admin/components/ui/status-badge';
import {
  activities,
  bookings,
  branches,
  COMPARISON_DIMENSIONS,
  FORMAT_OPTIONS,
  GRANULARITY_OPTIONS,
  movies,
  previousDateRange,
  queryAnalytics,
  scopeRows,
  showtimes,
  SHOWTIME_STATUS_OPTIONS,
  TIME_RANGE_OPTIONS,
  tickets,
} from '@/admin/api/dataset';
import { formatCompactVnd, formatCurrency, formatTime } from '@/admin/lib/format';
import { DashboardTemplate } from '@/admin/templates';

const numberFormatter = new Intl.NumberFormat('vi-VN');

function deltaText(current, previous) {
  if (!previous) return 'Chưa có số liệu kỳ trước';
  const percent = ((current - previous) / previous) * 100;
  const sign = percent > 0 ? '+' : '';
  return `${sign}${percent.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}% so với kỳ trước`;
}

function FilterField({ id, label, children }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-neutral-500">
        {label}
      </label>
      {children}
    </div>
  );
}

function ChartCard({ title, description, children, action }) {
  return (
    <Card className="min-w-0 p-4 md:p-6">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-[-0.025em] text-neutral-900">{title}</h2>
          {description ? <p className="mt-1 text-xs text-neutral-500">{description}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

function EmptyChart() {
  return (
    <div className="flex h-60 items-center justify-center text-sm text-neutral-400">
      Không có dữ liệu trong khoảng thời gian đã chọn.
    </div>
  );
}

function TimeLineChart({
  title,
  description,
  data,
  dataKey,
  color,
  formatter,
  tickFormatter,
  label,
}) {
  return (
    <ChartCard
      title={title}
      description={description}
      action={
        data.length > 1 && data[data.length - 1][dataKey] > data[0][dataKey] ? (
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-success">
            <TrendingUp size={14} aria-hidden="true" />
            Tăng
          </span>
        ) : null
      }
    >
      {data.length === 0 ? (
        <EmptyChart />
      ) : (
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
              <CartesianGrid
                stroke="var(--color-neutral-200)"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: 'var(--color-neutral-500)' }}
              />
              <YAxis
                tickFormatter={tickFormatter}
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: 'var(--color-neutral-500)' }}
              />
              <Tooltip formatter={formatter} labelFormatter={(value) => `${label}: ${value}`} />
              <Line
                type="monotone"
                dataKey={dataKey}
                name={title}
                stroke={color}
                strokeWidth={2.5}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

function shortBranchLabel(label) {
  return label.replace(/^Rạp\s*/, '').split(' - ')[0];
}

function RankingCard({ title, description, rows, metric }) {
  const sorted = [...rows].sort((left, right) => right[metric] - left[metric]).slice(0, 5);
  const max = Math.max(...sorted.map((row) => row[metric]), 1);

  return (
    <Card className="min-w-0 p-4 md:p-6">
      <div className="mb-4">
        <h2 className="text-lg font-semibold tracking-[-0.025em] text-neutral-900">{title}</h2>
        {description ? <p className="mt-1 text-xs text-neutral-500">{description}</p> : null}
      </div>
      {sorted.length === 0 ? (
        <EmptyChart />
      ) : (
        <ol className="space-y-4">
          {sorted.map((movie, index) => (
            <li key={movie.key}>
              <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-neutral-100 text-xs font-medium text-neutral-600">
                    {index + 1}
                  </span>
                  <span className="truncate font-medium text-neutral-800">{movie.label}</span>
                </span>
                <span className="shrink-0 text-xs font-medium text-neutral-600">
                  {metric === 'revenue'
                    ? formatCurrency(movie.revenue)
                    : metric === 'tickets'
                      ? `${numberFormatter.format(movie.tickets)} vé`
                      : `${movie.occupancy.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-100">
                <div
                  className="h-full rounded-full bg-primary-600 transition-[width] duration-300"
                  style={{ width: `${(movie[metric] / max) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

function ActivityCard() {
  const iconFor = (action) => {
    if (action.includes('soát vé')) return ScanLine;
    if (action.includes('giá')) return CreditCard;
    if (action.includes('suất')) return CalendarDays;
    return Activity;
  };

  return (
    <Card className="p-4 md:p-6">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold tracking-[-0.025em] text-neutral-900">
          Hoạt động gần đây
        </h2>
        <PermissionGate permission={PERMISSIONS.AUDIT_READ}>
          <Link
            to="/admin/audit-logs"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:underline"
          >
            Xem nhật ký
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </PermissionGate>
      </div>
      <ul className="divide-y divide-neutral-200">
        {activities.map((item) => {
          const Icon = iconFor(item.action);
          return (
            <li key={item.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-500">
                <Icon size={16} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm leading-5 text-neutral-700">
                  <strong className="font-medium text-neutral-900">{item.actor}</strong>{' '}
                  {item.action}
                </p>
                <p className="truncate text-xs text-neutral-500">{item.target}</p>
              </div>
              <span className="shrink-0 text-xs text-neutral-400">{formatTime(item.time)}</span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function UpcomingShowtimesCard({ branchId }) {
  const visibleShowtimes = scopeRows(showtimes, branchId).slice(0, 4);

  return (
    <Card className="p-4 md:p-6">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold tracking-[-0.025em] text-neutral-900">
          Suất chiếu sắp diễn ra
        </h2>
        <PermissionGate permission={PERMISSIONS.SHOWTIME_READ}>
          <Link
            to="/admin/showtimes/calendar"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:underline"
          >
            Lịch chiếu
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </PermissionGate>
      </div>
      <ul className="space-y-3">
        {visibleShowtimes.map((showtime) => (
          <li key={showtime.id} className="rounded-lg border border-neutral-200 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-neutral-900">{showtime.movie}</p>
                <p className="mt-1 text-xs text-neutral-500">
                  {formatTime(showtime.start)} · {showtime.room}
                </p>
              </div>
              <StatusBadge status={showtime.status} showDot={false} />
            </div>
          </li>
        ))}
        {visibleShowtimes.length === 0 ? (
          <li className="text-sm text-neutral-400">Không có suất chiếu sắp diễn ra.</li>
        ) : null}
      </ul>
    </Card>
  );
}

function OperationsCard({ query, branchId }) {
  const scopedBookings = scopeRows(bookings, branchId);
  const scopedTickets = scopeRows(tickets, branchId);
  const rows = [
    { label: 'Suất chiếu trong kỳ', value: numberFormatter.format(query.totals.showtimes) },
    {
      label: 'Suất đang mở bán',
      value: numberFormatter.format(
        query.records.filter((record) => record.status === 'on-sale').length,
      ),
    },
    {
      label: 'Đơn chờ thanh toán',
      value: numberFormatter.format(
        scopedBookings.filter((booking) => booking.status === 'draft').length,
      ),
    },
    {
      label: 'Đơn thành công',
      value: numberFormatter.format(query.totals.confirmed),
    },
    {
      label: 'Vé đã check-in',
      value: numberFormatter.format(
        scopedTickets.filter((ticket) => ticket.status === 'checked-in').length,
      ),
    },
    {
      label: 'Doanh thu hoàn vé',
      value: formatCurrency(query.totals.refunded),
    },
  ];

  return (
    <Card className="p-4 md:p-6">
      <h2 className="text-lg font-semibold tracking-[-0.025em] text-neutral-900">
        Tổng quan vận hành
      </h2>
      <dl className="mt-4 divide-y divide-neutral-200 text-sm">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-4 py-2.5 first:pt-0 last:pb-0"
          >
            <dt className="text-neutral-500">{row.label}</dt>
            <dd className="text-right font-medium text-neutral-900">{row.value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { branchId, branchName, isBranchScoped } = useAuth();
  const [filters, setFilters] = useState({
    range: '30d',
    from: '',
    to: '',
    branchId: 'all',
    movieId: 'all',
    format: 'all',
    status: 'all',
    granularity: 'auto',
    compareBy: isBranchScoped ? 'movie' : 'branch',
  });

  const setFilter = (name, value) => setFilters((current) => ({ ...current, [name]: value }));
  const effectiveBranchId = isBranchScoped ? branchId : filters.branchId;

  // Manager không được so sánh giữa các cụm rạp khác.
  useEffect(() => {
    if (isBranchScoped && filters.compareBy === 'branch') {
      setFilter('compareBy', 'movie');
    }
  }, [isBranchScoped, filters.compareBy]);

  const comparisonDimensions = useMemo(
    () =>
      COMPARISON_DIMENSIONS.filter((dimension) => !isBranchScoped || dimension.value !== 'branch'),
    [isBranchScoped],
  );

  const query = useMemo(
    () =>
      queryAnalytics({
        range: filters.range,
        from: filters.from || undefined,
        to: filters.to || undefined,
        branchId: effectiveBranchId,
        movieId: filters.movieId,
        format: filters.format,
        status: filters.status,
        granularity: filters.granularity,
      }),
    [effectiveBranchId, filters],
  );

  const previous = useMemo(() => {
    const bounds = previousDateRange(query.bounds);
    return queryAnalytics({
      range: 'custom',
      from: bounds.from,
      to: bounds.to,
      branchId: effectiveBranchId,
      movieId: filters.movieId,
      format: filters.format,
      status: filters.status,
    });
  }, [effectiveBranchId, filters.movieId, filters.format, filters.status, query.bounds]);

  const comparisonDimension =
    comparisonDimensions.find((dimension) => dimension.value === filters.compareBy) ??
    comparisonDimensions[0];
  const comparisonData = query[comparisonDimension.dataKey];
  const usePieComparison = comparisonData.length > MAXIMUM_ELEMENTS_IN_BAR_CHART;
  const pieColorMap = useMemo(() => buildPieColorMap(comparisonData), [comparisonData]);
  const pieLegendItems = useMemo(
    () =>
      [...comparisonData].sort((left, right) =>
        String(left.label).localeCompare(String(right.label), 'vi'),
      ),
    [comparisonData],
  );
  const sharedPieLabels = usePieComparison ? comparisonData.map((item) => item.label) : undefined;

  const { totals } = query;
  const stats = [
    <StatCard
      key="revenue"
      label="Tổng doanh thu"
      value={formatCurrency(totals.revenue)}
      change={deltaText(totals.revenue, previous.totals.revenue)}
      icon={CreditCard}
      tone="primary"
    />,
    <StatCard
      key="tickets"
      label="Tổng vé đã bán"
      value={numberFormatter.format(totals.tickets)}
      change={deltaText(totals.tickets, previous.totals.tickets)}
      icon={Ticket}
      tone="success"
    />,
    <StatCard
      key="occupancy"
      label="Tỷ lệ lấp đầy"
      value={`${totals.occupancy.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`}
      hint={`${numberFormatter.format(totals.sold)} / ${numberFormatter.format(totals.capacity)} ghế của suất chiếu đã chọn`}
      icon={Users}
      tone="warning"
    />,
    <StatCard
      key="confirmed"
      label="Đơn đặt vé thành công"
      value={numberFormatter.format(totals.confirmed)}
      change={deltaText(totals.confirmed, previous.totals.confirmed)}
      icon={Receipt}
      tone="neutral"
    />,
  ];

  const selectedBranchName = isBranchScoped
    ? branchName
    : (branches.find((branch) => branch.id === filters.branchId)?.name ?? 'Toàn hệ thống');
  const selectedMovieName =
    movies.find((movie) => movie.id === filters.movieId)?.title ?? 'Tất cả phim';

  return (
    <DashboardTemplate
      title={isBranchScoped ? `Tổng quan rạp ${branchName}` : 'Tổng quan hệ thống'}
      description={
        isBranchScoped
          ? `Chỉ hiển thị số liệu của ${branchName}. Doanh thu, vé bán và tỷ lệ lấp đầy được tính từ cùng một bộ suất chiếu.`
          : 'Doanh thu, tình hình bán vé và hiệu quả hoạt động theo thời gian, phim và cụm rạp.'
      }
      stats={stats}
      actions={
        <PermissionGate permission={PERMISSIONS.REPORT_READ}>
          <Button variant="secondary" onClick={() => navigate('/admin/reports/revenue')}>
            Xem báo cáo
            <ArrowRight size={16} aria-hidden="true" />
          </Button>
        </PermissionGate>
      }
      charts={
        <>
          <Card className="min-w-0 p-4 xl:col-span-3">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
              <FilterField id="dashboard-range" label="Khoảng thời gian">
                <Select
                  id="dashboard-range"
                  value={filters.range}
                  onChange={(event) => setFilter('range', event.target.value)}
                >
                  {TIME_RANGE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </FilterField>
              {!isBranchScoped ? (
                <FilterField id="dashboard-branch" label="Cụm rạp">
                  <Select
                    id="dashboard-branch"
                    value={filters.branchId}
                    onChange={(event) => setFilter('branchId', event.target.value)}
                  >
                    <option value="all">Tất cả cụm rạp</option>
                    {branches.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.name}
                      </option>
                    ))}
                  </Select>
                </FilterField>
              ) : null}
              <FilterField id="dashboard-movie" label="Phim">
                <Select
                  id="dashboard-movie"
                  value={filters.movieId}
                  onChange={(event) => setFilter('movieId', event.target.value)}
                >
                  <option value="all">Tất cả phim</option>
                  {movies.map((movie) => (
                    <option key={movie.id} value={movie.id}>
                      {movie.title}
                    </option>
                  ))}
                </Select>
              </FilterField>
              <FilterField id="dashboard-format" label="Định dạng">
                <Select
                  id="dashboard-format"
                  value={filters.format}
                  onChange={(event) => setFilter('format', event.target.value)}
                >
                  <option value="all">Tất cả định dạng</option>
                  {FORMAT_OPTIONS.map((format) => (
                    <option key={format} value={format}>
                      {format}
                    </option>
                  ))}
                </Select>
              </FilterField>
              <FilterField id="dashboard-status" label="Trạng thái suất chiếu">
                <Select
                  id="dashboard-status"
                  value={filters.status}
                  onChange={(event) => setFilter('status', event.target.value)}
                >
                  <option value="all">Tất cả trạng thái</option>
                  {SHOWTIME_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </FilterField>
              <FilterField id="dashboard-granularity" label="Đơn vị thời gian">
                <Select
                  id="dashboard-granularity"
                  value={filters.granularity}
                  onChange={(event) => setFilter('granularity', event.target.value)}
                >
                  {GRANULARITY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </FilterField>
              <FilterField id="dashboard-compare-by" label="So sánh theo">
                <Select
                  id="dashboard-compare-by"
                  value={comparisonDimension.value}
                  onChange={(event) => setFilter('compareBy', event.target.value)}
                >
                  {comparisonDimensions.map((dimension) => (
                    <option key={dimension.value} value={dimension.value}>
                      {dimension.label}
                    </option>
                  ))}
                </Select>
              </FilterField>
            </div>
            {filters.range === 'custom' ? (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <FilterField id="dashboard-from" label="Từ ngày">
                  <input
                    id="dashboard-from"
                    type="date"
                    value={filters.from}
                    max={filters.to || undefined}
                    onChange={(event) => setFilter('from', event.target.value)}
                    className="h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm text-neutral-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  />
                </FilterField>
                <FilterField id="dashboard-to" label="Đến ngày">
                  <input
                    id="dashboard-to"
                    type="date"
                    value={filters.to}
                    min={filters.from || undefined}
                    onChange={(event) => setFilter('to', event.target.value)}
                    className="h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm text-neutral-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  />
                </FilterField>
              </div>
            ) : null}
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-neutral-200 pt-3 text-xs text-neutral-500">
              <span>
                <strong className="font-medium text-neutral-700">{selectedBranchName}</strong> ·{' '}
                {selectedMovieName} · {filters.format === 'all' ? 'Mọi định dạng' : filters.format}{' '}
                · {filters.status === 'all' ? 'Mọi trạng thái' : statusLabel(filters.status)} · So
                sánh theo {comparisonDimension.label}
              </span>
              <span>
                {query.bounds.from} → {query.bounds.to} ·{' '}
                {numberFormatter.format(query.records.length)} suất chiếu
              </span>
            </div>
          </Card>

          <div className="grid min-w-0 gap-6 md:grid-cols-2 xl:col-span-3 xl:grid-cols-3 [&>*]:min-w-0">
            <TimeLineChart
              title="Doanh thu theo thời gian"
              description="Tổng thanh toán thành công, đã trừ hoàn vé."
              data={query.timeSeries}
              dataKey="revenue"
              color="var(--color-primary-600)"
              formatter={(value) => formatCurrency(value)}
              tickFormatter={formatCompactVnd}
              label="Thời gian"
            />
            <TimeLineChart
              title="Số vé bán theo thời gian"
              description="Vé có trạng thái ISSUED sau thanh toán."
              data={query.timeSeries}
              dataKey="tickets"
              color="var(--color-success)"
              formatter={(value) => `${numberFormatter.format(value)} vé`}
              tickFormatter={(value) => numberFormatter.format(value)}
              label="Thời gian"
            />
            <TimeLineChart
              title="Tỷ lệ lấp đầy theo thời gian"
              description="Ghế đã bán / tổng ghế của các suất chiếu đã chọn."
              data={query.timeSeries}
              dataKey="occupancy"
              color="var(--color-warning)"
              formatter={(value) =>
                `${value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`
              }
              tickFormatter={(value) => `${Math.round(value)}%`}
              label="Thời gian"
            />
          </div>

          <div className="grid min-w-0 gap-6 md:grid-cols-2 xl:col-span-3 xl:grid-cols-3 [&>*]:min-w-0">
            <ComparisonChart
              title={`Doanh thu theo ${comparisonDimension.label}`}
              description={`So sánh doanh thu giữa các ${comparisonDimension.label.toLocaleLowerCase('vi-VN')}.`}
              data={comparisonData}
              dataKey="revenue"
              color="var(--color-primary-500)"
              colorMap={pieColorMap}
              sharedLabels={sharedPieLabels}
              formatValue={(value) => formatCurrency(value)}
              formatAxisTick={formatCompactVnd}
              formatLabel={comparisonDimension.value === 'branch' ? shortBranchLabel : undefined}
            />
            <ComparisonChart
              title={`Số vé bán theo ${comparisonDimension.label}`}
              description={`So sánh số vé ISSUED giữa các ${comparisonDimension.label.toLocaleLowerCase('vi-VN')}.`}
              data={comparisonData}
              dataKey="tickets"
              color="var(--color-success)"
              colorMap={pieColorMap}
              sharedLabels={sharedPieLabels}
              formatValue={(value) => `${numberFormatter.format(value)} vé`}
              formatAxisTick={(value) => numberFormatter.format(value)}
              formatLabel={comparisonDimension.value === 'branch' ? shortBranchLabel : undefined}
            />
            <ComparisonChart
              title={`Tỷ lệ lấp đầy theo ${comparisonDimension.label}`}
              description={`Hiệu suất sử dụng ghế giữa các ${comparisonDimension.label.toLocaleLowerCase('vi-VN')}.`}
              data={comparisonData}
              dataKey="occupancy"
              color="var(--color-warning)"
              colorMap={pieColorMap}
              sharedLabels={sharedPieLabels}
              formatValue={(value) =>
                `${value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`
              }
              formatAxisTick={(value) => `${Math.round(value)}%`}
              formatLabel={comparisonDimension.value === 'branch' ? shortBranchLabel : undefined}
              ratio
            />
          </div>

          {usePieComparison ? (
            <div className="xl:col-span-3">
              <PieLegend
                items={pieLegendItems}
                colorMap={pieColorMap}
                formatLabel={comparisonDimension.value === 'branch' ? shortBranchLabel : undefined}
              />
            </div>
          ) : null}

          <div className="grid min-w-0 gap-6 md:grid-cols-2 xl:col-span-3 [&>*]:min-w-0">
            <RankingCard
              title="Top phim theo doanh thu"
              description="Xếp hạng theo tổng doanh thu trong kỳ."
              rows={query.byMovie}
              metric="revenue"
            />
            <RankingCard
              title="Top phim theo số vé bán"
              description="Xếp hạng theo số vé ISSUED trong kỳ."
              rows={query.byMovie}
              metric="tickets"
            />
          </div>
        </>
      }
      activity={isBranchScoped ? null : <ActivityCard />}
      aside={
        <div className="space-y-6">
          <OperationsCard query={query} branchId={effectiveBranchId} />
          <UpcomingShowtimesCard branchId={effectiveBranchId} />
        </div>
      }
    />
  );
}

export function DashboardHeading() {
  return <PageHeader title="Tổng quan" />;
}
