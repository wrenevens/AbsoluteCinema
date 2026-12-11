import { useSearchParams } from 'react-router-dom';
import { useAdminCatalog } from '@/admin/api/catalog-context';
import { useAuth } from '@/admin/app/auth-context';
import { DataTable } from '@/admin/components/data-table/data-table';
import { Pagination } from '@/admin/components/list/pagination';
import { Button } from '@/admin/components/ui/button';
import { formatDate, formatTime } from '@/admin/lib/format';
import { seatLabel } from '@/features/booking/venues';

export const operationsPageSize = 20;
export const bookingStatuses = ['pending', 'paid', 'checked_in', 'cancelled', 'expired'];

export function formatOperationTime(value) {
  return value ? `${formatDate(value)} · ${formatTime(value)}` : '—';
}

export function formatBookingSeats(seats) {
  return seats.map(({ rowNo, colNo }) => seatLabel(rowNo, colNo)).join(', ') || '—';
}

export function useOperationsFilters() {
  const { branches } = useAdminCatalog();
  const [params, setParams] = useSearchParams();
  const { role, branchId } = useAuth();
  const requestedCinema = params.get('cinema');
  const cinema =
    role === 'admin'
      ? (branches.find(({ id }) => id === requestedCinema)?.id ?? '')
      : (branchId ?? '');
  const requestedPage = Number(params.get('page'));
  const page =
    Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= 1_000_000
      ? requestedPage
      : 1;

  function update(values) {
    const next = new URLSearchParams(params);
    next.delete('page');
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next);
  }

  return {
    params,
    cinema,
    cinemaLocked: role !== 'admin',
    page,
    update,
    setPage: (next) => update({ page: next > 1 ? next : null }),
  };
}

export function OperationsTable({ rows, total, page, onPageChange, ...tableProps }) {
  if (page > Math.max(1, Math.ceil(total / operationsPageSize))) {
    return (
      <div className="flex flex-wrap items-center gap-3 p-4 text-sm" role="status">
        <p>Trang này không còn dữ liệu.</p>
        <Button type="button" variant="secondary" onClick={() => onPageChange(1)}>
          Về trang đầu
        </Button>
      </div>
    );
  }
  return (
    <>
      <DataTable rows={rows} {...tableProps} />
      {total > operationsPageSize && (
        <Pagination
          page={page}
          pageSize={operationsPageSize}
          total={total}
          onPageChange={onPageChange}
        />
      )}
    </>
  );
}
