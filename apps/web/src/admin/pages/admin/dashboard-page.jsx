import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, Building2, DoorOpen, Film, Tags } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAdminCatalog } from '@/admin/api/catalog-context';
import { useAuth } from '@/admin/app/auth-context';
import { PERMISSIONS } from '@/admin/app/permissions';
import {
  buildPieColorMap,
  canUsePie,
  ComparisonChart,
  PieLegend,
} from '@/admin/components/charts/comparison-chart';
import { Button } from '@/admin/components/ui/button';
import { Card } from '@/admin/components/ui/card';
import { Select } from '@/admin/components/ui/input';
import { StatCard } from '@/admin/components/ui/stat-card';
import {
  formatCompactVnd,
  formatCurrency,
  formatDate,
  formatReportPeriod,
} from '@/admin/lib/format';
import { showtimeStatuses } from '@/admin/lib/showtimes';
import { DashboardTemplate } from '@/admin/templates';
import { CoreData } from './core-data';
import { isWeeklyReport, ReportFilters, reportGroups, useAnalyticsReport } from './report-data';

const number = new Intl.NumberFormat('vi-VN');
const percent = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const metrics = [
  {
    key: 'revenue',
    label: 'Doanh thu',
    color: 'var(--color-primary-600)',
    formatValue: formatCurrency,
    formatAxis: formatCompactVnd,
  },
  {
    key: 'sold',
    label: 'Số vé bán',
    color: 'var(--color-success)',
    formatValue: (value) => `${number.format(value)} vé`,
    formatAxis: (value) => number.format(value),
  },
  {
    key: 'occupancy',
    label: 'Tỷ lệ lấp đầy',
    color: 'var(--color-warning)',
    formatValue: (value) => `${percent.format(value)}%`,
    formatAxis: (value) => `${percent.format(value)}%`,
  },
];

const tickStyle = { fontSize: 11, fill: 'var(--color-neutral-500)' };

function TimeSeriesChart({ rows, metric, weekly }) {
  const formatPeriod = (value) => formatReportPeriod(value, weekly);
  const title = `${metric.label} theo thời gian`;
  return (
    <Card role="region" aria-label={title} className="p-4 md:p-6">
      <h2 className="mb-4 text-lg font-semibold text-neutral-900">{title}</h2>
      <ResponsiveContainer width="100%" height={240}>
        <LineChart data={rows} margin={{ top: 8, right: 16, bottom: 4 }}>
          <CartesianGrid stroke="var(--color-neutral-200)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tickFormatter={formatPeriod}
            minTickGap={20}
            tickLine={false}
            axisLine={false}
            tick={tickStyle}
          />
          <YAxis
            width={72}
            allowDecimals={metric.key !== 'sold'}
            tickFormatter={metric.formatAxis}
            tickLine={false}
            axisLine={false}
            tick={tickStyle}
          />
          <Tooltip formatter={metric.formatValue} labelFormatter={formatPeriod} />
          <Line
            dataKey={metric.key}
            name={metric.label}
            stroke={metric.color}
            strokeWidth={2.5}
            dot={rows.length === 1}
            type="monotone"
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </Card>
  );
}

function MovieRanking({ rows, metric, title }) {
  const ranked = rows
    .filter((row) => row[metric.key] > 0)
    .sort((a, b) => b[metric.key] - a[metric.key])
    .slice(0, 5);
  const max = ranked[0]?.[metric.key];
  return (
    <Card role="region" aria-label={title} className="p-4 md:p-6">
      <h2 className="mb-4 text-lg font-semibold text-neutral-900">{title}</h2>
      {ranked.length > 0 ? (
        <ol className="space-y-4">
          {ranked.map((movie) => (
            <li key={movie.key}>
              <div className="mb-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-sm">
                <span className="font-medium">{movie.label}</span>
                <span>{metric.formatValue(movie[metric.key])}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-neutral-100" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-primary-600"
                  style={{ width: `${(movie[metric.key] / max) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-neutral-600">Chưa có số liệu xếp hạng trong kỳ.</p>
      )}
    </Card>
  );
}

function DashboardCharts({ data, cinemaLocked, granularity }) {
  const groups = Object.entries(reportGroups).filter(
    ([key]) => !cinemaLocked || key !== 'byBranch',
  );
  const [selectedGroup, setSelectedGroup] = useState(groups[0][0]);
  const [group, groupLabel] = groups.find(([key]) => key === selectedGroup) ?? groups[0];
  const rows = data[group];
  const formatLabel =
    group === 'byStatus' ? (label) => showtimeStatuses[label] ?? 'Không xác định' : undefined;
  const pieMetrics = metrics.filter(({ key }) => canUsePie(rows, key, key === 'occupancy'));
  const pieColors = pieMetrics.length ? buildPieColorMap(rows) : undefined;
  const pieLabels = pieColors ? Object.keys(pieColors) : undefined;

  if (!data.totals.showtimes) {
    return (
      <Card role="status" className="p-6 text-center text-sm text-neutral-600">
        Không có suất chiếu phù hợp.
      </Card>
    );
  }

  return (
    <div className="grid gap-6">
      <p className="text-sm text-neutral-600">
        {formatDate(data.bounds.from)} – {formatDate(data.bounds.to)} ·{' '}
        {number.format(data.totals.showtimes)} suất chiếu
      </p>
      <div className="grid min-w-0 gap-6 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
        {metrics.map((metric) => (
          <TimeSeriesChart
            key={metric.key}
            rows={data.timeSeries}
            metric={metric}
            weekly={isWeeklyReport(data.bounds, granularity)}
          />
        ))}
      </div>
      <section aria-label="So sánh kết quả" className="grid gap-4">
        <label className="grid w-fit gap-1 text-sm">
          So sánh theo
          <Select value={group} onChange={(event) => setSelectedGroup(event.target.value)}>
            {groups.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        <div className="grid min-w-0 gap-6 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
          {metrics.map((metric) => (
            <ComparisonChart
              key={metric.key}
              title={`${metric.label} theo ${groupLabel.toLocaleLowerCase('vi-VN')}`}
              data={rows}
              dataKey={metric.key}
              color={metric.color}
              formatValue={metric.formatValue}
              formatAxisTick={metric.formatAxis}
              formatLabel={formatLabel}
              colorMap={pieColors}
              sharedLabels={pieLabels}
              ratio={metric.key === 'occupancy'}
            />
          ))}
        </div>
        {pieColors && <PieLegend items={rows} colorMap={pieColors} formatLabel={formatLabel} />}
      </section>
      <div className="grid gap-6 md:grid-cols-2">
        <MovieRanking rows={data.byMovie} metric={metrics[0]} title="Top phim theo doanh thu" />
        <MovieRanking rows={data.byMovie} metric={metrics[1]} title="Top phim theo số vé bán" />
      </div>
    </div>
  );
}

function DashboardAnalytics() {
  const { filters, cinemaLocked, update, query, filterKey } = useAnalyticsReport({
    limit: 1,
    showGranularity: true,
  });
  return (
    <section aria-label="Phân tích kinh doanh" className="xl:col-span-3">
      <ReportFilters
        key={filterKey}
        filters={filters}
        cinemaLocked={cinemaLocked}
        update={update}
        showGranularity
      />
      {query.isEnabled ? (
        <CoreData query={query}>
          {(data) => (
            <DashboardCharts
              data={data}
              cinemaLocked={cinemaLocked}
              granularity={filters.granularity}
            />
          )}
        </CoreData>
      ) : (
        <p role="status" className="text-sm text-neutral-600">
          Chọn ngày bắt đầu và ngày kết thúc để xem báo cáo.
        </p>
      )}
    </section>
  );
}

export default function DashboardPage() {
  const { branches, genres, movies, rooms } = useAdminCatalog();
  const { branchId, can } = useAuth();
  const canReadReports = can(PERMISSIONS.REPORT_READ);
  const branchName = branches.find(({ id }) => id === branchId)?.name;
  const cards = [
    { label: 'Cụm rạp', count: branches.length, path: 'branches', icon: Building2 },
    { label: 'Phòng chiếu', count: rooms.length, path: 'rooms', icon: DoorOpen },
    { label: 'Phim trong danh mục', count: movies.length, path: 'movies', icon: Film },
    { label: 'Thể loại', count: genres.length, path: 'genres', icon: Tags },
  ];
  return (
    <DashboardTemplate
      title="Tổng quan"
      description={
        branchName ? `Danh mục vận hành tại ${branchName}` : 'Danh mục vận hành toàn hệ thống'
      }
      actions={
        canReadReports && (
          <Button asChild variant="secondary">
            <Link to="/admin/reports/revenue">
              Xem báo cáo <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        )
      }
      stats={cards.map(({ label, count, path, icon }) => (
        <Link to={`/admin/${path}`} key={path}>
          <StatCard label={label} value={count.toLocaleString('vi-VN')} icon={icon} />
        </Link>
      ))}
      charts={canReadReports && <DashboardAnalytics />}
    />
  );
}
