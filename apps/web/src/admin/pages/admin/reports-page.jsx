import { useState } from 'react';
import { DataTable } from '@/admin/components/data-table/data-table';
import { Card } from '@/admin/components/ui/card';
import { Select } from '@/admin/components/ui/input';
import { PageHeader } from '@/admin/components/ui/page-header';
import { StatCard } from '@/admin/components/ui/stat-card';
import { formatCurrency, formatDate, formatReportPeriod } from '@/admin/lib/format';
import { showtimeStatuses } from '@/admin/lib/showtimes';
import { PageShell } from '@/admin/templates';
import { CoreData } from './core-data';
import { OperationsTable } from './operations-data';
import { isWeeklyReport, ReportFilters, reportGroups, useAnalyticsReport } from './report-data';

const numberFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const number = (value) => numberFormat.format(value);
const percent = (value) => `${number(value)}%`;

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
    cell: (row) => showtimeStatuses[row.status] ?? 'Không xác định',
  },
  { key: 'sold', header: 'Ghế đã bán', align: 'right', cell: (row) => number(row.sold) },
];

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
              cell: (row) => formatReportPeriod(row.label, isWeeklyReport(data.bounds)),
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
            {Object.entries(reportGroups).map(([value, label]) => (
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
            header: reportGroups[group],
            cell: (row) =>
              group === 'byStatus' ? (showtimeStatuses[row.label] ?? 'Không xác định') : row.label,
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
  const { filters, cinemaLocked, page, update, setPage, query, filterKey } = useAnalyticsReport();

  return (
    <PageShell>
      <PageHeader
        title={revenue ? 'Báo cáo doanh thu' : 'Báo cáo tổng hợp'}
        description="Dữ liệu theo ngày chiếu, giờ Việt Nam."
      />
      <ReportFilters
        key={filterKey}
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
