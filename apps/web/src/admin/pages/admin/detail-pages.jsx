import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { adminApi } from '@/admin/api';
import { useAdminData } from '@/admin/api/provider';
import { Pencil, Printer, QrCode, ScanLine, SlidersHorizontal } from 'lucide-react';
import { PermissionGate } from '@/admin/app/auth-context';
import { PERMISSIONS } from '@/admin/app/permissions';
import { useToast } from '@/admin/components/feedback/toast';
import { DataTable } from '@/admin/components/data-table/data-table';
import { Button } from '@/admin/components/ui/button';
import { Card } from '@/admin/components/ui/card';
import { StatusBadge } from '@/admin/components/ui/status-badge';
import { bookings, branches, movies, rooms, showtimes, tickets } from '@/admin/api/dataset';
import { formatCurrency, formatDate, formatTime } from '@/admin/lib/format';
import { canEditShowtime, showtimeSalesLabel, showtimeSaveError } from '@/admin/lib/showtimes';
import { DetailTemplate, PageShell } from '@/admin/templates';

const linkButtonClass =
  'inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-200 bg-white px-4 text-sm font-medium text-neutral-800 shadow-sm transition-colors duration-150 hover:bg-neutral-50 active:bg-neutral-100';

function MissingRecord({ label, backTo }) {
  return (
    <PageShell>
      <div className="rounded-xl border border-neutral-200 bg-white p-6 text-center">
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-neutral-900">
          Không tìm thấy {label}
        </h1>
        <p className="mt-2 text-sm text-neutral-500">
          Bản ghi có thể đã bị xóa hoặc không tồn tại.
        </p>
        <Link to={backTo} className={`mt-4 ${linkButtonClass} inline-flex`}>
          Quay lại danh sách
        </Link>
      </div>
    </PageShell>
  );
}

function EditLink({ to, permission, label = 'Chỉnh sửa' }) {
  return (
    <PermissionGate permission={permission}>
      <Link to={to} className={linkButtonClass}>
        <Pencil size={16} aria-hidden="true" />
        {label}
      </Link>
    </PermissionGate>
  );
}

function InfoGrid({ items }) {
  return (
    <Card className="p-4 md:p-6">
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <div
            key={item.label}
            className="border-b border-neutral-100 pb-4 last:border-0 sm:border-b-0 sm:pb-0"
          >
            <dt className="text-xs font-medium text-neutral-500">{item.label}</dt>
            <dd className="mt-1 text-sm text-neutral-900">{item.value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export function MovieDetailPage() {
  const { id } = useParams();
  const { push } = useToast();
  const movie = movies.find((item) => item.id === id);
  if (!movie) return <MissingRecord label="phim" backTo="/admin/movies" />;

  const relatedShowtimes = showtimes.filter((showtime) => showtime.movieId === movie.id);

  return (
    <DetailTemplate
      title={movie.title}
      description="Thông tin chi tiết và lịch chiếu của phim."
      backTo="/admin/movies"
      actions={
        <>
          <EditLink to={`/admin/movies/${movie.id}/edit`} permission={PERMISSIONS.MOVIE_UPDATE} />
          <PermissionGate permission={PERMISSIONS.MOVIE_UPDATE}>
            <Button
              variant="secondary"
              onClick={() => push(`Đã ngừng phát hành “${movie.title}”.`, 'warning')}
            >
              Ngừng phát hành
            </Button>
          </PermissionGate>
        </>
      }
      profile={[
        { label: 'Thời lượng', value: `${movie.duration} phút` },
        { label: 'Khởi chiếu', value: formatDate(movie.releaseDate) },
        { label: 'Thể loại', value: movie.genres.join(', ') },
        { label: 'Trạng thái', value: <StatusBadge status={movie.status} /> },
      ]}
      tabs={[
        {
          id: 'overview',
          label: 'Tổng quan',
          content: (
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <InfoGrid
                  items={[
                    { label: 'Đạo diễn', value: movie.director },
                    { label: 'Diễn viên', value: movie.cast },
                    { label: 'Ngôn ngữ', value: movie.language },
                    { label: 'Độ tuổi', value: movie.rating },
                    { label: 'Doanh thu', value: formatCurrency(movie.revenue) },
                    { label: 'Vé đã bán', value: movie.tickets.toLocaleString('vi-VN') },
                  ]}
                />
              </div>
              <Card className="p-4 md:p-6">
                <h2 className="text-xl font-semibold tracking-[-0.025em] text-neutral-900">
                  Nội dung phim
                </h2>
                <p className="mt-2 text-sm leading-6 text-neutral-600">{movie.description}</p>
                <a
                  href={movie.trailer}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-flex text-sm font-medium text-primary-600 hover:underline"
                >
                  Xem trailer
                </a>
              </Card>
            </div>
          ),
        },
        {
          id: 'showtimes',
          label: `Lịch chiếu (${relatedShowtimes.length})`,
          content: (
            <DataTable
              columns={[
                {
                  key: 'start',
                  header: 'Thời gian',
                  cell: (row) => `${formatDate(row.start)} · ${formatTime(row.start)}`,
                },
                {
                  key: 'branch',
                  header: 'Cụm rạp',
                  cell: (row) => <span className="text-neutral-500">{row.branch}</span>,
                },
                { key: 'room', header: 'Phòng' },
                { key: 'sold', header: 'Đã bán', cell: showtimeSalesLabel },
                {
                  key: 'status',
                  header: 'Trạng thái',
                  cell: (row) => <StatusBadge status={row.status} />,
                },
              ]}
              rows={relatedShowtimes}
              emptyMessage="Phim này chưa có suất chiếu nào."
            />
          ),
        },
      ]}
    />
  );
}

export function BranchDetailPage() {
  const { id } = useParams();
  const branch = branches.find((item) => item.id === id);
  if (!branch) return <MissingRecord label="cụm rạp" backTo="/admin/branches" />;

  const branchRooms = rooms.filter((room) => room.branchId === branch.id);

  return (
    <DetailTemplate
      title={branch.name}
      description="Thông tin cụm rạp và danh sách phòng chiếu trực thuộc."
      backTo="/admin/branches"
      actions={
        <EditLink to={`/admin/branches/${branch.id}/edit`} permission={PERMISSIONS.BRANCH_UPDATE} />
      }
      profile={[
        { label: 'Địa điểm', value: branch.city },
        { label: 'Phòng chiếu', value: `${branch.rooms} phòng` },
        { label: 'Giờ hoạt động', value: branch.hours },
        { label: 'Trạng thái', value: <StatusBadge status={branch.status} /> },
      ]}
      tabs={[
        {
          id: 'overview',
          label: 'Tổng quan',
          content: (
            <InfoGrid
              items={[
                { label: 'Mã cụm rạp', value: branch.id },
                { label: 'Địa chỉ', value: branch.address },
                { label: 'Số điện thoại', value: branch.phone },
                { label: 'Email', value: branch.email },
                { label: 'Cập nhật lần cuối', value: formatDate(branch.updatedAt) },
              ]}
            />
          ),
        },
        {
          id: 'rooms',
          label: `Phòng chiếu (${branchRooms.length})`,
          content: (
            <DataTable
              columns={[
                {
                  key: 'name',
                  header: 'Phòng',
                  cell: (row) => <span className="font-medium text-neutral-900">{row.name}</span>,
                },
                { key: 'format', header: 'Định dạng' },
                { key: 'capacity', header: 'Sức chứa', cell: (row) => `${row.capacity} ghế` },
                {
                  key: 'seatMap',
                  header: 'Sơ đồ ghế',
                  cell: (row) => <span className="text-neutral-500">{row.seatMap}</span>,
                },
                {
                  key: 'status',
                  header: 'Trạng thái',
                  cell: (row) => <StatusBadge status={row.status} />,
                },
              ]}
              rows={branchRooms}
              emptyMessage="Cụm rạp này chưa có phòng chiếu."
            />
          ),
        },
        {
          id: 'contact',
          label: 'Liên hệ',
          content: (
            <Card className="p-4 md:p-6">
              <dl className="grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-neutral-500">Số điện thoại</dt>
                  <dd className="mt-1 text-sm text-neutral-900">{branch.phone}</dd>
                </div>
                <div>
                  <dt className="text-xs text-neutral-500">Email</dt>
                  <dd className="mt-1 text-sm text-neutral-900">{branch.email}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-neutral-500">Giờ hoạt động</dt>
                  <dd className="mt-1 text-sm text-neutral-900">{branch.hours}</dd>
                </div>
              </dl>
            </Card>
          ),
        },
      ]}
    />
  );
}

export function RoomDetailPage() {
  const { id } = useParams();
  const room = rooms.find((item) => item.id === id);
  if (!room) return <MissingRecord label="phòng chiếu" backTo="/admin/rooms" />;

  const roomShowtimes = showtimes.filter((showtime) =>
    showtime.roomId
      ? showtime.roomId === room.id
      : showtime.branchId === room.branchId && showtime.room === room.name,
  );

  return (
    <DetailTemplate
      title={room.name}
      description="Thông tin phòng chiếu và sơ đồ ghế được sử dụng."
      backTo="/admin/rooms"
      actions={
        <>
          <EditLink to={`/admin/rooms/${room.id}/edit`} permission={PERMISSIONS.ROOM_UPDATE} />
          <PermissionGate permission={PERMISSIONS.SEAT_MAP_READ}>
            <Link to="/admin/seat-map" className={linkButtonClass}>
              <SlidersHorizontal size={16} aria-hidden="true" />
              Sơ đồ ghế
            </Link>
          </PermissionGate>
        </>
      }
      profile={[
        { label: 'Cụm rạp', value: room.branch },
        { label: 'Định dạng', value: room.format },
        { label: 'Sức chứa', value: `${room.capacity} ghế` },
        { label: 'Trạng thái', value: <StatusBadge status={room.status} /> },
      ]}
      tabs={[
        {
          id: 'overview',
          label: 'Tổng quan',
          content: (
            <InfoGrid
              items={[
                { label: 'Mã phòng', value: room.id },
                { label: 'Sơ đồ ghế', value: room.seatMap },
                { label: 'Ghế đã đặt', value: `${room.occupied} / ${room.capacity}` },
                {
                  label: 'Tỷ lệ lấp đầy',
                  value: `${Math.round((room.occupied / room.capacity) * 100)}%`,
                },
              ]}
            />
          ),
        },
        {
          id: 'showtimes',
          label: `Suất chiếu (${roomShowtimes.length})`,
          content: (
            <DataTable
              columns={[
                {
                  key: 'movie',
                  header: 'Phim',
                  cell: (row) => <span className="font-medium text-neutral-900">{row.movie}</span>,
                },
                {
                  key: 'start',
                  header: 'Thời gian',
                  cell: (row) => `${formatDate(row.start)} · ${formatTime(row.start)}`,
                },
                { key: 'sold', header: 'Đã bán', cell: showtimeSalesLabel },
                {
                  key: 'status',
                  header: 'Trạng thái',
                  cell: (row) => <StatusBadge status={row.status} />,
                },
              ]}
              rows={roomShowtimes}
              emptyMessage="Phòng này chưa có suất chiếu."
            />
          ),
        },
      ]}
    />
  );
}

const nextShowtimeStatus = {
  draft: ['scheduled', 'Xác nhận lịch chiếu'],
  scheduled: ['on-sale', 'Mở bán vé'],
  'on-sale': ['started', 'Bắt đầu chiếu'],
  started: ['completed', 'Kết thúc suất chiếu'],
};

export function ShowtimeDetailPage() {
  const { id } = useParams();
  const { push } = useToast();
  const { saveShowtime } = useAdminData();
  const [busy, setBusy] = useState(false);
  const showtime = showtimes.find((item) => item.id === id);
  if (!showtime) return <MissingRecord label="suất chiếu" backTo="/admin/showtimes" />;

  const isHttp = adminApi.source === 'http';
  const showtimeTickets = isHttp ? [] : tickets.filter((ticket) => ticket.movie === showtime.movie);
  const next = nextShowtimeStatus[showtime.status];
  async function advance() {
    if (!next || busy) return;
    setBusy(true);
    try {
      saveShowtime(await adminApi.showtimes.transition(id, next[0]));
      push('Đã cập nhật trạng thái suất chiếu.');
    } catch (error) {
      push(showtimeSaveError(error), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <DetailTemplate
      title={showtime.movie}
      description={`Suất chiếu ${formatDate(showtime.start)} lúc ${formatTime(showtime.start)}.`}
      backTo="/admin/showtimes"
      actions={
        <>
          {(!isHttp || canEditShowtime(showtime.status)) && (
            <EditLink
              to={`/admin/showtimes/${showtime.id}/edit`}
              permission={PERMISSIONS.SHOWTIME_UPDATE}
            />
          )}
          <PermissionGate permission={PERMISSIONS.SHOWTIME_UPDATE}>
            {next && (
              <Button onClick={advance} disabled={busy}>
                {next[1]}
              </Button>
            )}
          </PermissionGate>
        </>
      }
      profile={[
        {
          label: 'Bắt đầu',
          value: `${formatDate(showtime.start)} · ${formatTime(showtime.start)}`,
        },
        ...(showtime.end
          ? [
              {
                label: 'Kết thúc',
                value: `${formatDate(showtime.end)} · ${formatTime(showtime.end)}`,
              },
            ]
          : []),
        { label: 'Phòng chiếu', value: showtime.room },
        { label: 'Cụm rạp', value: showtime.branch },
        { label: 'Trạng thái', value: <StatusBadge status={showtime.status} /> },
      ]}
      tabs={[
        {
          id: 'overview',
          label: 'Tổng quan',
          content: (
            <InfoGrid
              items={[
                { label: 'Mã suất chiếu', value: showtime.id },
                { label: 'Định dạng', value: showtime.format },
                {
                  label: 'Giá vé cơ bản',
                  value:
                    showtime.price == null ? 'Theo bảng giá ghế' : formatCurrency(showtime.price),
                },
                {
                  label: 'Vé đã bán',
                  value: showtimeSalesLabel(showtime),
                },
                {
                  label: 'Tỷ lệ lấp đầy',
                  value:
                    showtime.sold != null && showtime.capacity
                      ? `${Math.round((showtime.sold / showtime.capacity) * 100)}%`
                      : '—',
                },
              ]}
            />
          ),
        },
        ...(!isHttp
          ? [
              {
                id: 'tickets',
                label: `Danh sách vé (${showtimeTickets.length})`,
                content: (
                  <DataTable
                    columns={[
                      {
                        key: 'code',
                        header: 'Mã vé',
                        cell: (row) => (
                          <span className="font-medium text-primary-600">{row.code}</span>
                        ),
                      },
                      { key: 'customer', header: 'Khách hàng' },
                      { key: 'seat', header: 'Ghế' },
                      {
                        key: 'status',
                        header: 'Trạng thái',
                        cell: (row) => <StatusBadge status={row.status} />,
                      },
                    ]}
                    rows={showtimeTickets}
                    emptyMessage="Chưa có vé cho suất chiếu này."
                  />
                ),
              },
            ]
          : []),
      ]}
    />
  );
}

export function BookingDetailPage() {
  const { id } = useParams();
  const { push } = useToast();
  const booking = bookings.find((item) => item.id === id);
  if (!booking) return <MissingRecord label="đơn đặt vé" backTo="/admin/bookings" />;

  const bookingTickets = tickets.filter((ticket) => ticket.bookingCode === booking.code);

  return (
    <DetailTemplate
      title={`Đơn ${booking.code}`}
      description="Thông tin đặt vé, ghế đã chọn và trạng thái thanh toán."
      backTo="/admin/bookings"
      actions={
        <>
          <Button
            variant="secondary"
            onClick={() => push('Mẫu vé đã được chuẩn bị để in.', 'info')}
          >
            <Printer size={16} aria-hidden="true" />
            In vé
          </Button>
          <PermissionGate permission={PERMISSIONS.BOOKING_UPDATE}>
            <Button
              variant="secondary"
              onClick={() => push('Đã gửi yêu cầu hủy đơn đặt vé.', 'warning')}
            >
              Hủy vé
            </Button>
          </PermissionGate>
        </>
      }
      profile={[
        { label: 'Khách hàng', value: booking.customer },
        { label: 'Tổng tiền', value: formatCurrency(booking.amount) },
        { label: 'Thanh toán', value: <StatusBadge status={booking.payment} showDot={false} /> },
        { label: 'Trạng thái', value: <StatusBadge status={booking.status} /> },
      ]}
      tabs={[
        {
          id: 'overview',
          label: 'Thông tin đặt vé',
          content: (
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <InfoGrid
                  items={[
                    { label: 'Mã đặt chỗ', value: booking.code },
                    { label: 'Điện thoại', value: booking.phone },
                    { label: 'Phim', value: booking.movie },
                    { label: 'Suất chiếu', value: booking.showtime },
                    { label: 'Cụm rạp', value: booking.branch },
                    {
                      label: 'Ngày đặt',
                      value: `${formatDate(booking.createdAt)} · ${formatTime(booking.createdAt)}`,
                    },
                  ]}
                />
              </div>
              <Card className="flex flex-col items-center justify-center p-6 text-center">
                <QrCode size={64} className="text-neutral-900" aria-hidden="true" />
                <p className="mt-4 text-sm font-medium text-neutral-900">Mã QR vé điện tử</p>
                <p className="mt-1 text-xs text-neutral-500">{booking.code}</p>
                <Link
                  to="/admin/check-in"
                  className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-primary-600 hover:underline"
                >
                  <ScanLine size={14} aria-hidden="true" />
                  Đến trang soát vé
                </Link>
              </Card>
            </div>
          ),
        },
        {
          id: 'tickets',
          label: `Vé & ghế (${bookingTickets.length})`,
          content: (
            <DataTable
              columns={[
                {
                  key: 'code',
                  header: 'Mã vé',
                  cell: (row) => <span className="font-medium text-primary-600">{row.code}</span>,
                },
                { key: 'seat', header: 'Ghế' },
                {
                  key: 'showtime',
                  header: 'Suất chiếu',
                  cell: (row) => <span className="text-neutral-500">{row.showtime}</span>,
                },
                {
                  key: 'status',
                  header: 'Trạng thái',
                  cell: (row) => <StatusBadge status={row.status} />,
                },
              ]}
              rows={bookingTickets}
              emptyMessage="Không tìm thấy vé thuộc đơn đặt này."
            />
          ),
        },
        {
          id: 'history',
          label: 'Lịch sử trạng thái',
          content: (
            <Card className="p-4 md:p-6">
              <ol className="space-y-4">
                <li className="flex gap-3">
                  <span className="mt-1.5 size-2 rounded-full bg-success" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-medium text-neutral-900">Đơn hàng được xác nhận</p>
                    <p className="text-xs text-neutral-500">
                      {formatDate(booking.createdAt)} · {formatTime(booking.createdAt)}
                    </p>
                  </div>
                </li>
                <li className="flex gap-3">
                  <span className="mt-1.5 size-2 rounded-full bg-primary-600" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-medium text-neutral-900">Thanh toán được ghi nhận</p>
                    <p className="text-xs text-neutral-500">
                      {formatDate(booking.createdAt)} · {formatTime(booking.createdAt)}
                    </p>
                  </div>
                </li>
                <li className="flex gap-3">
                  <span className="mt-1.5 size-2 rounded-full bg-neutral-300" aria-hidden="true" />
                  <div>
                    <p className="text-sm text-neutral-600">Chờ khách hàng check-in tại rạp</p>
                    <p className="text-xs text-neutral-500">Dự kiến trước giờ suất chiếu 15 phút</p>
                  </div>
                </li>
              </ol>
            </Card>
          ),
        },
      ]}
    />
  );
}
