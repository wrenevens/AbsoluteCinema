import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useParams } from 'react-router-dom';
import { request, requestPage } from '@/admin/api/http-client';
import { useAdminCatalog } from '@/admin/api/catalog-context';
import { PermissionGate } from '@/admin/app/auth-context';
import { PERMISSIONS } from '@/admin/app/permissions';
import { DataTable } from '@/admin/components/data-table/data-table';
import { useToast } from '@/admin/components/feedback/toast';
import { Button } from '@/admin/components/ui/button';
import { Card } from '@/admin/components/ui/card';
import { Input, Select } from '@/admin/components/ui/input';
import { StatusBadge, statusLabel } from '@/admin/components/ui/status-badge';
import { formatCurrency } from '@/admin/lib/format';
import { DetailTemplate, PageShell } from '@/admin/templates';
import { ApiError, isResourceNotFound } from '@/services/apiClient';
import { PageHeader } from '@/admin/components/ui/page-header';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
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
const bookingsKey = ['admin', 'bookings'];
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
    queryKey: [...bookingsKey, filters],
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

function cancellationError(error) {
  if (isResourceNotFound(error)) return 'Không tìm thấy đơn đặt vé.';
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Bạn không có quyền hủy đơn đặt vé.';
    if (error.code === 'BOOKING_NOT_CANCELLABLE') {
      return 'Đơn đặt vé không còn đủ điều kiện hủy theo chính sách hiện tại.';
    }
    if (error.code === 'PAYMENT_UNAVAILABLE') {
      return 'Chưa thể đối soát thanh toán. Vui lòng thử lại sau.';
    }
  }
  return 'Không thể hủy đơn đặt vé. Vui lòng thử lại.';
}

function BookingCancellation({ bookingPath, detailKey, row }) {
  const client = useQueryClient();
  const { push } = useToast();
  const cancel = useMutation({
    mutationFn: () => request(`${bookingPath}/cancel`, { method: 'POST' }),
    onSuccess: async ({ status }) => {
      const cancelled = status === 'cancelled';
      await client.cancelQueries({ queryKey: detailKey });
      client.setQueryData(
        detailKey,
        (detail) =>
          detail && {
            ...detail,
            status,
            cancelUntil: null,
            cancellationPending: !cancelled,
          },
      );
      push(
        cancelled ? 'Đã hủy đơn đặt vé.' : 'Đã gửi yêu cầu hủy. Đang đối soát thanh toán.',
        cancelled ? 'success' : 'info',
      );
      await client.invalidateQueries({ queryKey: bookingsKey });
    },
    onError: () => client.invalidateQueries({ queryKey: detailKey }),
  });

  if (row.status === 'cancelled' && !cancel.isError) return null;

  const label = row.bookingCode ? `đơn ${row.bookingCode}` : 'đơn đặt vé này';
  const refund = row.status === 'paid' ? ' Tiền hoàn được tính theo chính sách hiện hành.' : '';

  return (
    <section aria-label="Hủy đặt vé" className="mb-6 flex flex-wrap items-center gap-3 text-sm">
      {row.cancellationPending ? (
        <p role="status">Đang đối soát thanh toán để hoàn tất yêu cầu hủy.</p>
      ) : row.cancelUntil ? (
        <>
          <ConfirmationDialog
            trigger={
              <Button type="button" variant="destructive" disabled={cancel.isPending}>
                {cancel.isPending ? 'Đang hủy…' : 'Hủy đơn đặt vé'}
              </Button>
            }
            title={`Hủy ${label}?`}
            description={`Sau khi hủy, ghế sẽ được trả lại cho suất chiếu.${refund}`}
            confirmLabel="Xác nhận hủy"
            destructive
            onConfirm={() => cancel.mutate()}
          />
          <p>Có thể hủy trước {formatOperationTime(row.cancelUntil)}.</p>
        </>
      ) : (
        !cancel.isError && <p>Đơn đặt vé hiện không đủ điều kiện hủy.</p>
      )}
      {cancel.isError && <p role="alert">{cancellationError(cancel.error)}</p>}
    </section>
  );
}

export function BookingDetailPage() {
  const { branches } = useAdminCatalog();
  const { id } = useParams();
  const { search } = useLocation();
  const backTo = reservationsPath + search;
  const bookingPath = `${reservationsPath}/${encodeURIComponent(id)}`;
  const detailKey = [...bookingsKey, 'detail', id];
  const query = useQuery({
    queryKey: detailKey,
    queryFn: ({ signal }) => request(bookingPath, { signal }),
    refetchInterval: ({ state: { data } }) =>
      data?.cancellationPending || (data?.refundAmount != null && !data.refundedAt) ? 5000 : false,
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
      <PermissionGate permission={PERMISSIONS.BOOKING_UPDATE}>
        <BookingCancellation key={id} bookingPath={bookingPath} detailKey={detailKey} row={row} />
      </PermissionGate>
      <h2 className="mb-3 font-semibold">Combo đã đặt</h2>
      <DataTable columns={comboColumns} rows={row.combos} emptyMessage="Đơn này không có combo." />
    </DetailTemplate>
  );
}
