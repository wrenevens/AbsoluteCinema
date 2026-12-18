import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useParams } from 'react-router-dom';
import { request, requestPage } from '@/admin/api/http-client';
import { useAdminCatalog } from '@/admin/api/catalog-context';
import { DataTable } from '@/admin/components/data-table/data-table';
import { Button } from '@/admin/components/ui/button';
import { Card } from '@/admin/components/ui/card';
import { Input, Select } from '@/admin/components/ui/input';
import { StatusBadge, statusLabel } from '@/admin/components/ui/status-badge';
import { formatCurrency } from '@/admin/lib/format';
import { DetailTemplate, PageShell } from '@/admin/templates';
import { isResourceNotFound } from '@/services/apiClient';
import { PageHeader } from '@/admin/components/ui/page-header';
import { CoreData } from './core-data';
import {
  bookingStatuses,
  formatBookingSeats,
  formatOperationTime,
  OperationsTable,
  operationsPageSize,
  useOperationsFilters,
} from './operations-data';

const reservationsPath = '/admin/bookings';
const codePattern = '[0-9A-HJKMNP-TV-Za-hjkmnp-tv-z]{10}';
const validCode = new RegExp(`^${codePattern}$`);
const cinemaName = (branches, id) => branches.find((branch) => branch.id === id)?.name ?? '—';

export function BookingsPage() {
  const { branches } = useAdminCatalog();
  const { cinema, cinemaLocked, page, params, update, setPage } = useOperationsFilters();
  const { search } = useLocation();
  const submittedCode = params.get('code') ?? '';
  const code = validCode.test(submittedCode) ? submittedCode.toUpperCase() : '';
  const requestedStatus = params.get('status');
  const status = bookingStatuses.includes(requestedStatus) ? requestedStatus : '';
  const filters = { cinemaId: cinema, status, code, page, limit: operationsPageSize };
  const query = useQuery({
    queryKey: ['admin', 'bookings', filters],
    queryFn: ({ signal }) => requestPage(reservationsPath, filters, signal),
  });
  const columns = [
    {
      key: 'bookingCode',
      header: 'Mã đặt vé',
      cell: (row) => (
        <Link
          className="font-medium text-primary-700 underline underline-offset-2"
          to={`${reservationsPath}/${encodeURIComponent(row.bookingId)}${search}`}
        >
          {row.bookingCode ?? 'Xem đơn'}
        </Link>
      ),
    },
    { key: 'movieTitle', header: 'Phim' },
    { key: 'cinema', header: 'Cụm rạp', cell: (row) => cinemaName(branches, row.cinemaId) },
    { key: 'startsAt', header: 'Suất chiếu', cell: (row) => formatOperationTime(row.startsAt) },
    { key: 'contactName', header: 'Khách đặt vé', cell: (row) => row.contactName || '—' },
    { key: 'status', header: 'Trạng thái', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'total',
      header: 'Tổng tiền',
      align: 'right',
      cell: (row) => formatCurrency(row.totalAmount),
    },
  ];

  return (
    <PageShell>
      <PageHeader title="Quản lý đặt vé" />
      <Card className="mb-6 p-4">
        <form
          key={`${cinema}:${status}:${code}`}
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const values = new FormData(event.currentTarget);
            update({
              cinema: cinemaLocked ? '' : values.get('cinema'),
              status: values.get('status'),
              code: String(values.get('code')).toUpperCase(),
            });
          }}
        >
          <label className="grid w-full gap-1 text-sm sm:w-52">
            Cụm rạp
            <Select name="cinema" defaultValue={cinema} disabled={cinemaLocked}>
              <option value="">Tất cả cụm rạp</option>
              {branches.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          </label>
          <label className="grid w-full gap-1 text-sm sm:w-48">
            Trạng thái
            <Select name="status" defaultValue={status}>
              <option value="">Tất cả trạng thái</option>
              {bookingStatuses.map((value) => (
                <option key={value} value={value}>
                  {statusLabel(value)}
                </option>
              ))}
            </Select>
          </label>
          <label className="grid w-full gap-1 text-sm sm:w-48">
            Mã đặt vé (10 ký tự)
            <Input
              name="code"
              defaultValue={code}
              pattern={codePattern}
              maxLength={10}
              autoComplete="off"
              className="h-10 uppercase"
            />
          </label>
          <Button type="submit">Lọc đặt vé</Button>
        </form>
      </Card>
      <CoreData query={query}>
        {({ items, meta }) => (
          <OperationsTable
            rows={items}
            columns={columns}
            rowKey={(row) => row.bookingId}
            emptyMessage="Không có đơn đặt vé phù hợp."
            total={meta.totalItems}
            page={page}
            onPageChange={setPage}
          />
        )}
      </CoreData>
    </PageShell>
  );
}

const comboColumns = [
  { key: 'name', header: 'Combo' },
  { key: 'quantity', header: 'Số lượng', align: 'right' },
  {
    key: 'unitPrice',
    header: 'Đơn giá',
    align: 'right',
    cell: (row) => formatCurrency(row.unitPrice),
  },
];

export function BookingDetailPage() {
  const { branches } = useAdminCatalog();
  const { id } = useParams();
  const { search } = useLocation();
  const backTo = reservationsPath + search;
  const query = useQuery({
    queryKey: ['admin', 'bookings', 'detail', id],
    queryFn: ({ signal }) => request(`${reservationsPath}/${encodeURIComponent(id)}`, { signal }),
  });
  if (!query.data) {
    return (
      <DetailTemplate title="Chi tiết đặt vé" backTo={backTo}>
        {isResourceNotFound(query.error) ? (
          <p role="alert">Không tìm thấy đơn đặt vé.</p>
        ) : (
          <CoreData query={query}>{() => null}</CoreData>
        )}
      </DetailTemplate>
    );
  }
  const row = query.data;
  return (
    <DetailTemplate
      title={row.bookingCode ? `Đặt vé ${row.bookingCode}` : 'Chi tiết đặt vé'}
      backTo={backTo}
      profile={[
        { label: 'Trạng thái', value: <StatusBadge status={row.status} /> },
        { label: 'Khách đặt vé', value: row.contactName || '—' },
        { label: 'Cụm rạp', value: cinemaName(branches, row.cinemaId) },
        { label: 'Phim', value: row.movieTitle },
        { label: 'Suất chiếu', value: formatOperationTime(row.startsAt) },
        { label: 'Ghế', value: formatBookingSeats(row.seats) },
        { label: 'Ngày đặt', value: formatOperationTime(row.createdAt) },
        { label: 'Tổng tiền', value: formatCurrency(row.totalAmount) },
        { label: 'Thanh toán lúc', value: formatOperationTime(row.paidAt) },
        { label: 'Soát vé lúc', value: formatOperationTime(row.checkedInAt) },
        ...(row.refundAmount == null
          ? []
          : [
              { label: 'Số tiền hoàn', value: formatCurrency(row.refundAmount) },
              {
                label: 'Trạng thái hoàn tiền',
                value: row.refundedAt ? formatOperationTime(row.refundedAt) : 'Đang chờ hoàn tiền',
              },
            ]),
      ]}
    >
      <h2 className="mb-3 font-semibold">Combo đã đặt</h2>
      <DataTable columns={comboColumns} rows={row.combos} emptyMessage="Đơn này không có combo." />
    </DetailTemplate>
  );
}
