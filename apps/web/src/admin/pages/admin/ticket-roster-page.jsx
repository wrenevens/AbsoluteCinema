import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { requestAll, requestPage } from '@/admin/api/http-client';
import { branches, movies, rooms } from '@/admin/api/dataset';
import { Button } from '@/admin/components/ui/button';
import { Card } from '@/admin/components/ui/card';
import { Select } from '@/admin/components/ui/input';
import { PageHeader } from '@/admin/components/ui/page-header';
import { StatusBadge } from '@/admin/components/ui/status-badge';
import { showtimeCollection } from '@/admin/lib/showtimes';
import { PageShell } from '@/admin/templates';
import { CoreData } from './core-data';
import {
  formatBookingSeats,
  formatOperationTime,
  OperationsTable,
  operationsPageSize,
  useOperationsFilters,
} from './operations-data';

const rosterStatuses = ['on_sale', 'started', 'completed'];
const columns = [
  { key: 'bookingCode', header: 'Mã đặt vé' },
  { key: 'contactName', header: 'Khách đặt vé', cell: (row) => row.contactName || '—' },
  { key: 'seats', header: 'Ghế', cell: (row) => formatBookingSeats(row.seats) },
  { key: 'status', header: 'Trạng thái', cell: (row) => <StatusBadge status={row.status} /> },
  {
    key: 'checkedInAt',
    header: 'Soát vé lúc',
    cell: (row) => formatOperationTime(row.checkedInAt),
  },
];

export function TicketRosterPage() {
  const { cinema, cinemaLocked, page, params, update, setPage } = useOperationsFilters();
  const selectedCinema = cinema || branches[0]?.id;
  const collection = showtimeCollection(selectedCinema);
  const showtimes = useQuery({
    queryKey: ['admin', 'ticket-roster', 'showtimes', selectedCinema],
    queryFn: ({ signal }) => requestAll(collection, {}, signal),
    select: (rows) => rows.filter(({ status }) => rosterStatuses.includes(status)),
    enabled: Boolean(selectedCinema),
  });
  const selectedShowtime = params.get('showtime');
  const showtime = showtimes.data?.find(({ id }) => id === selectedShowtime);
  const attendees = useQuery({
    queryKey: ['admin', 'ticket-roster', 'attendees', selectedCinema, showtime?.id, page],
    enabled: Boolean(showtime),
    queryFn: ({ signal }) =>
      requestPage(
        `${collection}/${encodeURIComponent(showtime.id)}/attendees`,
        { page, limit: operationsPageSize },
        signal,
      ),
  });

  return (
    <PageShell>
      <PageHeader
        title="Danh sách vé"
        actions={
          <Button asChild variant="secondary">
            <Link to="/admin/check-in">Soát vé</Link>
          </Button>
        }
      />
      {selectedCinema ? (
        <>
          <Card className="mb-6 p-4">
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <label className="grid gap-1 text-sm">
                Cụm rạp
                <Select
                  value={selectedCinema}
                  disabled={cinemaLocked}
                  onChange={(event) => update({ cinema: event.target.value, showtime: null })}
                >
                  {branches.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="grid gap-1 text-sm">
                Suất chiếu
                <Select
                  value={showtime?.id ?? ''}
                  disabled={!showtimes.data?.length}
                  onChange={(event) => update({ showtime: event.target.value })}
                >
                  <option value="">Chọn suất chiếu</option>
                  {showtimes.data?.map((row) => (
                    <option key={row.id} value={row.id}>
                      {movies.find(({ id }) => id === row.movieId)?.title ?? 'Phim'} ·{' '}
                      {formatOperationTime(row.startsAt)} ·{' '}
                      {rooms.find(({ id }) => id === row.auditoriumId)?.name ?? 'Phòng chiếu'}
                    </option>
                  ))}
                </Select>
              </label>
            </div>
          </Card>
          <CoreData query={showtimes}>
            {(rows) =>
              showtime ? (
                <CoreData query={attendees}>
                  {({ items, meta }) => (
                    <OperationsTable
                      rows={items}
                      columns={columns}
                      rowKey={(row) => row.bookingId}
                      total={meta.totalItems}
                      page={page}
                      onPageChange={setPage}
                      emptyMessage="Suất chiếu này chưa có vé đã thanh toán."
                    />
                  )}
                </CoreData>
              ) : (
                <p role="status" className="text-sm text-neutral-600">
                  {selectedShowtime
                    ? 'Suất chiếu đã chọn không có trong danh sách của cụm rạp này.'
                    : rows.length
                      ? 'Chọn suất chiếu để xem vé đã thanh toán và vé đã soát.'
                      : 'Cụm rạp này chưa có suất chiếu để xem danh sách vé.'}
                </p>
              )
            }
          </CoreData>
        </>
      ) : (
        <p>Chưa có cụm rạp.</p>
      )}
    </PageShell>
  );
}
