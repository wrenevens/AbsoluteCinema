import { adminApi } from '@/admin/api';
import { useAdminData } from '@/admin/api/provider';
import { useToast } from '@/admin/components/feedback/toast';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Eye, Pencil, Plus } from 'lucide-react';
import { PermissionGate, useAuth } from '@/admin/app/auth-context';
import { PERMISSIONS } from '@/admin/app/permissions';
import { DataTable } from '@/admin/components/data-table/data-table';
import { Pagination } from '@/admin/components/list/pagination';
import { StatusBadge, statusLabel } from '@/admin/components/ui/status-badge';
import {
  auditLogs,
  bookings,
  branches,
  combos,
  concessions,
  customers,
  employees,
  genres,
  movies,
  pricingRules,
  rooms,
  scopeRows,
  showtimes,
  surcharges,
  tickets,
} from '@/admin/api/dataset';
import { formatCurrency, formatDate, formatTime } from '@/admin/lib/format';
import { canEditShowtime, showtimeSalesLabel } from '@/admin/lib/showtimes';
import { paginate } from '@/admin/lib/pagination';
import { ListTemplate } from '@/admin/templates';

const linkClass =
  'rounded-md p-1.5 text-neutral-500 transition-colors duration-150 hover:bg-neutral-100 hover:text-primary-600';

function statusOptions(statuses, allLabel = 'Tất cả trạng thái') {
  return [
    { value: 'all', label: allLabel },
    ...statuses.map((status) => ({ value: status, label: statusLabel(status) })),
  ];
}

function valueOptions(values, allLabel) {
  return [{ value: 'all', label: allLabel }, ...values.map((value) => ({ value, label: value }))];
}

function CreateButton({ to, label, permission }) {
  if (!to) return null;
  return (
    <PermissionGate permission={permission}>
      <Link
        to={to}
        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-medium text-white shadow-sm transition-colors duration-150 hover:bg-primary-700 active:bg-primary-800"
      >
        <Plus size={16} aria-hidden="true" />
        {label}
      </Link>
    </PermissionGate>
  );
}

function RowActions({
  row,
  detailPath,
  editPath,
  editPermission,
  label,
  domain,
  deletePermission,
}) {
  const { reload } = useAdminData();
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  async function remove() {
    if (!window.confirm(`Xóa ${label(row)}?`)) return;
    setBusy(true);
    try {
      await adminApi[domain].remove(row.id);
      await reload();
      push('Đã xóa bản ghi.');
    } catch (error) {
      push(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex justify-end gap-1">
      {adminApi.source === 'http' && domain && (
        <PermissionGate permission={deletePermission}>
          <button type="button" disabled={busy} onClick={remove} className={linkClass}>
            Xóa
          </button>
        </PermissionGate>
      )}
      {detailPath ? (
        <Link to={detailPath(row)} aria-label={`Xem chi tiết ${label(row)}`} className={linkClass}>
          <Eye size={16} aria-hidden="true" />
        </Link>
      ) : null}
      {editPath ? (
        <PermissionGate permission={editPermission}>
          <Link to={editPath(row)} aria-label={`Chỉnh sửa ${label(row)}`} className={linkClass}>
            <Pencil size={16} aria-hidden="true" />
          </Link>
        </PermissionGate>
      ) : null}
    </div>
  );
}

function createListPage(config) {
  return function ConfiguredListPage() {
    const { branchId, isBranchScoped } = useAuth();
    const filters = useMemo(
      () =>
        (config.filters ?? [])
          .filter((filter) => !(isBranchScoped && filter.name === 'branch'))
          .map((filter) => {
            if (typeof filter.options === 'function') {
              return { ...filter, options: filter.options() };
            }
            if (adminApi.source !== 'http') return filter;
            if (filter.name === 'city' && config.rows === branches)
              return {
                ...filter,
                options: valueOptions(
                  [...new Set(branches.map((b) => b.city))],
                  'Tất cả tỉnh/thành',
                ),
              };
            if (filter.name === 'branch' && config.rows === rooms)
              return {
                ...filter,
                options: valueOptions([...new Set(rooms.map((r) => r.branch))], 'Tất cả cụm rạp'),
              };
            if (filter.name === 'genre' && config.rows === movies)
              return {
                ...filter,
                options: valueOptions(
                  genres.map((g) => g.name),
                  'Tất cả thể loại',
                ),
              };
            return filter;
          }),
      [isBranchScoped],
    );
    const rows = useMemo(() => {
      if (!isBranchScoped) return config.rows;
      if (config.branchScopeKey === 'id') {
        return config.rows.filter((row) => row.id === branchId);
      }
      return scopeRows(config.rows, branchId);
    }, [branchId, isBranchScoped]);
    const [query, setQuery] = useState('');
    const [page, setPage] = useState(1);
    const [filterValues, setFilterValues] = useState(() =>
      Object.fromEntries(filters.map((filter) => [filter.name, 'all'])),
    );

    const filteredRows = useMemo(() => {
      const keyword = query.trim().toLocaleLowerCase('vi-VN');

      return rows.filter((row) => {
        const matchesQuery =
          !keyword ||
          (config.searchKeys ?? []).some((key) =>
            String(row[key] ?? '')
              .toLocaleLowerCase('vi-VN')
              .includes(keyword),
          );

        const matchesFilters = filters.every((filter) => {
          const selected = filterValues[filter.name];
          if (!selected || selected === 'all') return true;
          const raw = filter.get ? filter.get(row) : row[filter.field ?? filter.name];
          const value = Array.isArray(raw) ? raw : [raw];
          return value.map(String).includes(selected);
        });

        return matchesQuery && matchesFilters;
      });
    }, [filterValues, filters, query, rows]);

    const pageSize = config.pageSize ?? 8;
    const visibleRows = paginate(filteredRows, page, pageSize);
    const columns = config.columns({
      label: config.label ?? ((row) => row.name ?? row.title ?? row.code ?? row.id),
    });

    return (
      <ListTemplate
        title={config.title}
        description={config.description}
        search={{
          value: query,
          onChange: (value) => {
            setQuery(value);
            setPage(1);
          },
          placeholder: config.searchPlaceholder,
          label: `Tìm kiếm ${config.title.toLowerCase()}`,
        }}
        filters={filters.map((filter) => ({
          ...filter,
          value: filterValues[filter.name],
          onChange: (value) => {
            setFilterValues((current) => ({ ...current, [filter.name]: value }));
            setPage(1);
          },
        }))}
        actions={
          <>
            {config.headerActions}
            <CreateButton
              to={
                adminApi.source === 'http' && config.rows === pricingRules ? null : config.createTo
              }
              label={config.createLabel ?? 'Thêm mới'}
              permission={config.createPermission}
            />
          </>
        }
        summary={`Tìm thấy ${filteredRows.length} / ${rows.length} bản ghi`}
      >
        <DataTable
          columns={columns}
          rows={visibleRows}
          emptyMessage={config.emptyMessage ?? 'Không tìm thấy bản ghi phù hợp.'}
        />
        <Pagination
          page={page}
          pageSize={pageSize}
          total={filteredRows.length}
          onPageChange={setPage}
        />
      </ListTemplate>
    );
  };
}

const movieDetailPath = (row) => `/admin/movies/${row.id}`;
const movieEditPath = (row) => `/admin/movies/${row.id}/edit`;
const branchDetailPath = (row) => `/admin/branches/${row.id}`;
const branchEditPath = (row) => `/admin/branches/${row.id}/edit`;
const roomDetailPath = (row) => `/admin/rooms/${row.id}`;
const roomEditPath = (row) => `/admin/rooms/${row.id}/edit`;
const showtimeDetailPath = (row) => `/admin/showtimes/${row.id}`;
const showtimeEditPath = (row) => `/admin/showtimes/${row.id}/edit`;
const bookingDetailPath = (row) => `/admin/bookings/${row.id}`;

export const MoviesPage = createListPage({
  title: 'Phim',
  description: 'Quản lý thông tin phim, poster, trailer và trạng thái phát hành.',
  rows: movies,
  pageSize: 5,
  searchKeys: ['title', 'director', 'cast'],
  searchPlaceholder: 'Tìm theo tên phim, đạo diễn, diễn viên...',
  createTo: '/admin/movies/create',
  createLabel: 'Thêm phim',
  createPermission: PERMISSIONS.MOVIE_CREATE,
  detailPath: movieDetailPath,
  editPath: movieEditPath,
  editPermission: PERMISSIONS.MOVIE_UPDATE,
  filters: [
    {
      name: 'genre',
      label: 'Thể loại',
      field: 'genres',
      options: valueOptions(
        [...new Set(movies.flatMap((movie) => movie.genres))],
        'Tất cả thể loại',
      ),
    },
    {
      name: 'status',
      label: 'Trạng thái',
      options: statusOptions(['showing', 'upcoming', 'ended']),
    },
  ],
  columns: ({ label }) => [
    {
      key: 'title',
      header: 'Tên phim',
      cell: (row) => (
        <div className="min-w-0">
          <p className="font-medium text-neutral-900">{label(row)}</p>
          <p className="mt-0.5 text-xs text-neutral-500">
            {row.duration} phút · {row.language}
          </p>
        </div>
      ),
    },
    {
      key: 'genres',
      header: 'Thể loại',
      cell: (row) => <span className="text-neutral-600">{row.genres.join(', ')}</span>,
    },
    { key: 'releaseDate', header: 'Khởi chiếu', cell: (row) => formatDate(row.releaseDate) },
    { key: 'status', header: 'Trạng thái', cell: (row) => <StatusBadge status={row.status} /> },
    { key: 'revenue', header: 'Doanh thu', cell: (row) => formatCurrency(row.revenue) },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: (row) => (
        <RowActions
          row={row}
          detailPath={movieDetailPath}
          editPath={movieEditPath}
          editPermission={PERMISSIONS.MOVIE_UPDATE}
          domain="movies"
          deletePermission={PERMISSIONS.MOVIE_DELETE}
          label={label}
        />
      ),
    },
  ],
});

export const GenresPage = createListPage({
  title: 'Thể loại phim',
  description: 'Phân loại phim theo thể loại để phục vụ tìm kiếm và lập lịch chiếu.',
  rows: genres,
  searchKeys: ['name', 'description'],
  searchPlaceholder: 'Tìm thể loại...',
  createTo: '/admin/genres/create',
  createLabel: 'Thêm thể loại',
  createPermission: PERMISSIONS.GENRE_CREATE,
  filters: [{ name: 'status', label: 'Trạng thái', options: statusOptions(['active', 'paused']) }],
  columns: ({ label }) => [
    {
      key: 'name',
      header: 'Tên thể loại',
      cell: (row) => <span className="font-medium text-neutral-900">{label(row)}</span>,
    },
    {
      key: 'description',
      header: 'Mô tả',
      cell: (row) => <span className="text-neutral-500">{row.description}</span>,
    },
    { key: 'movieCount', header: 'Số phim', cell: (row) => row.movieCount },
    { key: 'status', header: 'Trạng thái', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: (row) => (
        <RowActions
          row={row}
          editPath={(item) => `/admin/genres/${item.id}/edit`}
          editPermission={PERMISSIONS.GENRE_UPDATE}
          domain="genres"
          deletePermission={PERMISSIONS.GENRE_DELETE}
          label={label}
        />
      ),
    },
  ],
});

export const RoomsPage = createListPage({
  title: 'Phòng chiếu',
  description: 'Quản lý phòng chiếu, định dạng và sức chứa của từng cụm rạp.',
  rows: rooms,
  searchKeys: ['name', 'branch', 'format'],
  searchPlaceholder: 'Tìm phòng chiếu, cụm rạp...',
  createTo: '/admin/rooms/create',
  createLabel: 'Thêm phòng',
  createPermission: PERMISSIONS.ROOM_CREATE,
  detailPath: roomDetailPath,
  editPath: roomEditPath,
  editPermission: PERMISSIONS.ROOM_UPDATE,
  headerActions: (
    <Link
      to="/admin/seat-map"
      className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-200 bg-white px-4 text-sm font-medium text-neutral-800 shadow-sm transition-colors duration-150 hover:bg-neutral-50"
    >
      Sơ đồ ghế
    </Link>
  ),
  filters: [
    {
      name: 'branch',
      label: 'Cụm rạp',
      field: 'branch',
      options: valueOptions([...new Set(rooms.map((room) => room.branch))], 'Tất cả cụm rạp'),
    },
    {
      name: 'format',
      label: 'Định dạng',
      options: valueOptions([...new Set(rooms.map((room) => room.format))], 'Tất cả định dạng'),
    },
    { name: 'status', label: 'Trạng thái', options: statusOptions(['active', 'paused']) },
  ],
  columns: ({ label }) => [
    {
      key: 'name',
      header: 'Phòng',
      cell: (row) => <span className="font-medium text-neutral-900">{label(row)}</span>,
    },
    {
      key: 'branch',
      header: 'Cụm rạp',
      cell: (row) => <span className="text-neutral-500">{row.branch}</span>,
    },
    {
      key: 'format',
      header: 'Định dạng',
      cell: (row) => <span className="text-neutral-600">{row.format}</span>,
    },
    { key: 'capacity', header: 'Sức chứa', cell: (row) => `${row.capacity} ghế` },
    { key: 'status', header: 'Trạng thái', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: (row) => (
        <RowActions
          row={row}
          detailPath={roomDetailPath}
          editPath={roomEditPath}
          editPermission={PERMISSIONS.ROOM_UPDATE}
          domain="rooms"
          deletePermission={PERMISSIONS.ROOM_DELETE}
          label={label}
        />
      ),
    },
  ],
});

export const ShowtimesPage = createListPage({
  title: 'Suất chiếu',
  description: 'Lập lịch chiếu, mở bán vé và theo dõi trạng thái từng suất chiếu.',
  rows: showtimes,
  label: (row) => row.movie,
  searchKeys: ['movie', 'branch', 'room'],
  searchPlaceholder: 'Tìm phim, cụm rạp, phòng chiếu...',
  createTo: '/admin/showtimes/create',
  createLabel: 'Tạo suất chiếu',
  createPermission: PERMISSIONS.SHOWTIME_CREATE,
  detailPath: showtimeDetailPath,
  editPermission: PERMISSIONS.SHOWTIME_UPDATE,
  headerActions: (
    <Link
      to="/admin/showtimes/calendar"
      className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-200 bg-white px-4 text-sm font-medium text-neutral-800 shadow-sm transition-colors duration-150 hover:bg-neutral-50"
    >
      <CalendarDays size={16} aria-hidden="true" />
      Lịch chiếu
    </Link>
  ),
  filters: [
    {
      name: 'branch',
      label: 'Cụm rạp',
      field: 'branchId',
      options: () => [
        { value: 'all', label: 'Tất cả cụm rạp' },
        ...branches.map(({ id, name }) => ({ value: id, label: name })),
      ],
    },
    {
      name: 'format',
      label: 'Định dạng',
      options: valueOptions(['2D', '3D', 'IMAX'], 'Tất cả định dạng'),
    },
    {
      name: 'status',
      label: 'Trạng thái',
      options: statusOptions(
        adminApi.source === 'http'
          ? ['draft', 'scheduled', 'on-sale', 'started', 'completed', 'cancelled']
          : ['draft', 'scheduled', 'on-sale', 'paused', 'started', 'completed', 'cancelled'],
      ),
    },
  ],
  columns: ({ label }) => [
    {
      key: 'movie',
      header: 'Phim',
      cell: (row) => <span className="font-medium text-neutral-900">{label(row)}</span>,
    },
    {
      key: 'start',
      header: 'Bắt đầu',
      cell: (row) => (
        <div>
          <p className="text-neutral-800">{formatDate(row.start)}</p>
          <p className="text-xs text-neutral-500">{formatTime(row.start)}</p>
        </div>
      ),
    },
    {
      key: 'room',
      header: 'Phòng',
      cell: (row) => <span className="text-neutral-600">{row.room}</span>,
    },
    {
      key: 'branch',
      header: 'Cụm rạp',
      cell: (row) => <span className="text-neutral-500">{row.branch}</span>,
    },
    { key: 'sold', header: 'Đã bán', cell: showtimeSalesLabel },
    { key: 'status', header: 'Trạng thái', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: (row) => (
        <RowActions
          row={row}
          detailPath={showtimeDetailPath}
          editPath={
            adminApi.source !== 'http' || canEditShowtime(row.status) ? showtimeEditPath : undefined
          }
          editPermission={PERMISSIONS.SHOWTIME_UPDATE}
          label={label}
        />
      ),
    },
  ],
});

export const PricingPage = createListPage({
  title: 'Bảng giá vé',
  description: 'Thiết lập giá theo loại ghế, định dạng phim và cụm rạp áp dụng.',
  rows: pricingRules,
  searchKeys: ['name', 'seatType', 'format'],
  searchPlaceholder: 'Tìm bảng giá, loại ghế...',
  createTo: '/admin/pricing/create',
  createLabel: 'Thêm bảng giá',
  createPermission: PERMISSIONS.PRICING_CREATE,
  filters: [
    {
      name: 'format',
      label: 'Định dạng',
      options: valueOptions(
        [...new Set(pricingRules.map((rule) => rule.format))],
        'Tất cả định dạng',
      ),
    },
    {
      name: 'seatType',
      label: 'Loại ghế',
      options: valueOptions(
        [...new Set(pricingRules.map((rule) => rule.seatType))],
        'Tất cả loại ghế',
      ),
    },
    { name: 'status', label: 'Trạng thái', options: statusOptions(['active', 'paused']) },
  ],
  columns: ({ label }) => [
    {
      key: 'name',
      header: 'Bảng giá',
      cell: (row) => <span className="font-medium text-neutral-900">{row.name}</span>,
    },
    { key: 'seatType', header: 'Loại ghế', cell: (row) => row.seatType },
    { key: 'format', header: 'Định dạng', cell: (row) => row.format },
    {
      key: 'price',
      header: 'Giá vé',
      cell: (row) => (
        <span className="font-medium text-neutral-900">{formatCurrency(row.price)}</span>
      ),
    },
    {
      key: 'branch',
      header: 'Áp dụng',
      cell: (row) => <span className="text-neutral-500">{row.branch}</span>,
    },
    { key: 'status', header: 'Trạng thái', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: (row) => (
        <RowActions
          row={row}
          editPath={(item) => `/admin/pricing/${item.id}/edit`}
          editPermission={PERMISSIONS.PRICING_UPDATE}
          label={label}
        />
      ),
    },
  ],
});

export const SurchargesPage = createListPage({
  title: 'Phụ thu',
  description: 'Quản lý các khoản phụ thu theo ngày, khung giờ hoặc loại ghế.',
  rows: surcharges,
  searchKeys: ['name', 'type'],
  searchPlaceholder: 'Tìm phụ thu...',
  createTo: '/admin/surcharges/create',
  createLabel: 'Thêm phụ thu',
  createPermission: PERMISSIONS.PRICING_CREATE,
  filters: [{ name: 'status', label: 'Trạng thái', options: statusOptions(['active', 'paused']) }],
  columns: ({ label }) => [
    {
      key: 'name',
      header: 'Tên phụ thu',
      cell: (row) => <span className="font-medium text-neutral-900">{row.name}</span>,
    },
    { key: 'type', header: 'Áp dụng theo' },
    {
      key: 'value',
      header: 'Giá trị',
      cell: (row) => <span className="font-medium text-neutral-900">{row.value}</span>,
    },
    {
      key: 'branch',
      header: 'Cụm rạp',
      cell: (row) => <span className="text-neutral-500">{row.branch}</span>,
    },
    { key: 'status', header: 'Trạng thái', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: (row) => (
        <RowActions
          row={row}
          editPath={(item) => `/admin/surcharges/${item.id}/edit`}
          editPermission={PERMISSIONS.PRICING_UPDATE}
          label={label}
        />
      ),
    },
  ],
});

export const BookingsPage = createListPage({
  title: 'Đặt vé',
  description: 'Tra cứu đơn đặt vé, trạng thái thanh toán và danh sách ghế đã đặt.',
  rows: bookings,
  label: (row) => row.code,
  searchKeys: ['code', 'customer', 'phone', 'movie'],
  searchPlaceholder: 'Tìm mã đặt chỗ, khách hàng, phim...',
  detailPath: bookingDetailPath,
  filters: [
    {
      name: 'status',
      label: 'Trạng thái',
      options: statusOptions(['confirmed', 'draft', 'cancelled']),
    },
    {
      name: 'payment',
      label: 'Thanh toán',
      options: statusOptions(['paid', 'pending', 'refunded'], 'Tất cả thanh toán'),
    },
  ],
  columns: ({ label }) => [
    {
      key: 'code',
      header: 'Mã đặt chỗ',
      cell: (row) => <span className="font-medium text-primary-600">{label(row)}</span>,
    },
    {
      key: 'customer',
      header: 'Khách hàng',
      cell: (row) => (
        <div>
          <p className="text-neutral-900">{row.customer}</p>
          <p className="text-xs text-neutral-500">{row.phone}</p>
        </div>
      ),
    },
    {
      key: 'movie',
      header: 'Phim / Suất',
      cell: (row) => (
        <div>
          <p className="text-neutral-800">{row.movie}</p>
          <p className="text-xs text-neutral-500">{row.showtime}</p>
        </div>
      ),
    },
    { key: 'seats', header: 'Ghế', cell: (row) => row.seats },
    {
      key: 'amount',
      header: 'Tổng tiền',
      cell: (row) => (
        <span className="font-medium text-neutral-900">{formatCurrency(row.amount)}</span>
      ),
    },
    {
      key: 'payment',
      header: 'Thanh toán',
      cell: (row) => <StatusBadge status={row.payment} showDot={false} />,
    },
    { key: 'status', header: 'Trạng thái', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: (row) => <RowActions row={row} detailPath={bookingDetailPath} label={label} />,
    },
  ],
});

export const ConcessionsPage = createListPage({
  title: 'Bắp nước & Combo',
  description: 'Quản lý sản phẩm, giá bán và tồn kho tại cụm rạp.',
  rows: concessions,
  searchKeys: ['name', 'category'],
  searchPlaceholder: 'Tìm sản phẩm...',
  createTo: '/admin/concessions/create',
  createLabel: 'Thêm sản phẩm',
  createPermission: PERMISSIONS.CONCESSION_CREATE,
  headerActions: (
    <Link
      to="/admin/concessions/combos"
      className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-200 bg-white px-4 text-sm font-medium text-neutral-800 shadow-sm transition-colors duration-150 hover:bg-neutral-50"
    >
      Quản lý combo
    </Link>
  ),
  filters: [
    {
      name: 'category',
      label: 'Danh mục',
      options: valueOptions(
        [...new Set(concessions.map((item) => item.category))],
        'Tất cả danh mục',
      ),
    },
    { name: 'status', label: 'Trạng thái', options: statusOptions(['active', 'paused']) },
  ],
  columns: ({ label }) => [
    {
      key: 'name',
      header: 'Sản phẩm',
      cell: (row) => <span className="font-medium text-neutral-900">{label(row)}</span>,
    },
    {
      key: 'category',
      header: 'Danh mục',
      cell: (row) => <span className="text-neutral-500">{row.category}</span>,
    },
    {
      key: 'price',
      header: 'Giá bán',
      cell: (row) => (
        <span className="font-medium text-neutral-900">{formatCurrency(row.price)}</span>
      ),
    },
    { key: 'stock', header: 'Tồn kho', cell: (row) => `${row.stock} sp` },
    { key: 'status', header: 'Trạng thái', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: (row) => (
        <RowActions
          row={row}
          editPath={(item) => `/admin/concessions/${item.id}/edit`}
          editPermission={PERMISSIONS.CONCESSION_UPDATE}
          label={label}
        />
      ),
    },
  ],
});

export const CombosPage = createListPage({
  title: 'Combo',
  description: 'Cấu hình các gói combo bắp nước và giá bán đi kèm vé.',
  rows: combos,
  searchKeys: ['name', 'items'],
  searchPlaceholder: 'Tìm combo...',
  createTo: '/admin/concessions/combos/create',
  createLabel: 'Thêm combo',
  createPermission: PERMISSIONS.CONCESSION_CREATE,
  filters: [{ name: 'status', label: 'Trạng thái', options: statusOptions(['active', 'paused']) }],
  columns: ({ label }) => [
    {
      key: 'name',
      header: 'Combo',
      cell: (row) => <span className="font-medium text-neutral-900">{label(row)}</span>,
    },
    {
      key: 'items',
      header: 'Bao gồm',
      cell: (row) => <span className="text-neutral-500">{row.items}</span>,
    },
    {
      key: 'price',
      header: 'Giá bán',
      cell: (row) => (
        <span className="font-medium text-neutral-900">{formatCurrency(row.price)}</span>
      ),
    },
    { key: 'status', header: 'Trạng thái', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: (row) => (
        <RowActions
          row={row}
          editPath={(item) => `/admin/concessions/combos/${item.id}/edit`}
          editPermission={PERMISSIONS.CONCESSION_UPDATE}
          label={label}
        />
      ),
    },
  ],
});

export const CustomersPage = createListPage({
  title: 'Khách hàng',
  description: 'Danh sách khách hàng, lịch sử đặt vé và tổng chi tiêu.',
  rows: customers,
  searchKeys: ['name', 'phone', 'email'],
  searchPlaceholder: 'Tìm tên, điện thoại, email...',
  createTo: '/admin/customers/create',
  createLabel: 'Thêm khách hàng',
  createPermission: PERMISSIONS.CUSTOMER_CREATE,
  filters: [{ name: 'status', label: 'Trạng thái', options: statusOptions(['active', 'paused']) }],
  columns: ({ label }) => [
    {
      key: 'name',
      header: 'Họ tên',
      cell: (row) => <span className="font-medium text-neutral-900">{label(row)}</span>,
    },
    {
      key: 'phone',
      header: 'Điện thoại',
      cell: (row) => <span className="text-neutral-600">{row.phone}</span>,
    },
    {
      key: 'email',
      header: 'Email',
      cell: (row) => <span className="text-neutral-500">{row.email}</span>,
    },
    { key: 'bookings', header: 'Đơn hàng', cell: (row) => row.bookings },
    {
      key: 'spent',
      header: 'Tổng chi tiêu',
      cell: (row) => (
        <span className="font-medium text-neutral-900">{formatCurrency(row.spent)}</span>
      ),
    },
    { key: 'status', header: 'Trạng thái', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: (row) => (
        <RowActions
          row={row}
          editPath={(item) => `/admin/customers/${item.id}/edit`}
          editPermission={PERMISSIONS.CUSTOMER_UPDATE}
          label={label}
        />
      ),
    },
  ],
});

export const EmployeesPage = createListPage({
  title: 'Nhân viên',
  description: 'Quản lý nhân viên, ca làm việc và phân công cụm rạp.',
  rows: employees,
  searchKeys: ['name', 'role', 'branch', 'phone'],
  searchPlaceholder: 'Tìm nhân viên, vai trò, cụm rạp...',
  createTo: '/admin/employees/create',
  createLabel: 'Thêm nhân viên',
  createPermission: PERMISSIONS.EMPLOYEE_CREATE,
  filters: [
    {
      name: 'role',
      label: 'Vai trò',
      options: valueOptions([...new Set(employees.map((item) => item.role))], 'Tất cả vai trò'),
    },
    { name: 'status', label: 'Trạng thái', options: statusOptions(['active', 'paused']) },
  ],
  columns: ({ label }) => [
    {
      key: 'name',
      header: 'Họ tên',
      cell: (row) => <span className="font-medium text-neutral-900">{label(row)}</span>,
    },
    {
      key: 'role',
      header: 'Vai trò',
      cell: (row) => <span className="text-neutral-600">{row.role}</span>,
    },
    {
      key: 'branch',
      header: 'Cụm rạp',
      cell: (row) => <span className="text-neutral-500">{row.branch}</span>,
    },
    { key: 'shift', header: 'Ca làm', cell: (row) => row.shift },
    {
      key: 'phone',
      header: 'Điện thoại',
      cell: (row) => <span className="text-neutral-600">{row.phone}</span>,
    },
    { key: 'status', header: 'Trạng thái', cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: (row) => (
        <RowActions
          row={row}
          editPath={(item) => `/admin/employees/${item.id}/edit`}
          editPermission={PERMISSIONS.EMPLOYEE_UPDATE}
          label={label}
        />
      ),
    },
  ],
});

export const TicketQueuePage = createListPage({
  title: 'Vé & check-in',
  description: 'Danh sách vé theo suất chiếu và trạng thái xác minh.',
  rows: tickets,
  label: (row) => row.code,
  searchKeys: ['code', 'bookingCode', 'customer', 'seat'],
  searchPlaceholder: 'Tìm mã vé, mã đặt chỗ, khách hàng...',
  headerActions: (
    <Link
      to="/admin/check-in"
      className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-200 bg-white px-4 text-sm font-medium text-neutral-800 shadow-sm transition-colors duration-150 hover:bg-neutral-50"
    >
      Mở soát vé
    </Link>
  ),
  filters: [
    {
      name: 'status',
      label: 'Trạng thái',
      options: statusOptions(['valid', 'checked-in', 'cancelled', 'expired']),
    },
  ],
  columns: ({ label }) => [
    {
      key: 'code',
      header: 'Mã vé',
      cell: (row) => <span className="font-medium text-primary-600">{label(row)}</span>,
    },
    {
      key: 'bookingCode',
      header: 'Mã đặt chỗ',
      cell: (row) => <span className="text-neutral-600">{row.bookingCode}</span>,
    },
    {
      key: 'customer',
      header: 'Khách hàng',
      cell: (row) => <span className="text-neutral-900">{row.customer}</span>,
    },
    {
      key: 'showtime',
      header: 'Suất chiếu',
      cell: (row) => <span className="text-neutral-500">{row.showtime}</span>,
    },
    { key: 'seat', header: 'Ghế' },
    { key: 'status', header: 'Trạng thái', cell: (row) => <StatusBadge status={row.status} /> },
  ],
});

export const AuditLogsPage = createListPage({
  title: 'Nhật ký hoạt động',
  description: 'Theo dõi các thao tác quản trị và kết quả xác minh trên hệ thống.',
  rows: auditLogs,
  label: (row) => row.actor,
  searchKeys: ['actor', 'action', 'target', 'ip'],
  searchPlaceholder: 'Tìm người dùng, hành động, đối tượng...',
  filters: [
    {
      name: 'result',
      label: 'Kết quả',
      options: statusOptions(['resolved', 'failed'], 'Tất cả kết quả'),
    },
  ],
  columns: ({ label }) => [
    {
      key: 'time',
      header: 'Thời gian',
      cell: (row) => (
        <div>
          <p className="text-neutral-800">{formatDate(row.time)}</p>
          <p className="text-xs text-neutral-500">{formatTime(row.time)}</p>
        </div>
      ),
    },
    {
      key: 'actor',
      header: 'Người dùng',
      cell: (row) => <span className="font-medium text-neutral-900">{label(row)}</span>,
    },
    {
      key: 'action',
      header: 'Hành động',
      cell: (row) => <span className="text-neutral-700">{row.action}</span>,
    },
    {
      key: 'target',
      header: 'Đối tượng',
      cell: (row) => <span className="text-neutral-500">{row.target}</span>,
    },
    { key: 'ip', header: 'IP', cell: (row) => <span className="text-neutral-500">{row.ip}</span> },
    { key: 'result', header: 'Kết quả', cell: (row) => <StatusBadge status={row.result} /> },
  ],
});

export const BranchListPage = createListPage({
  title: 'Cụm rạp',
  description: 'Quản lý cụm rạp, địa điểm và trạng thái hoạt động.',
  rows: branches,
  branchScopeKey: 'id',
  searchKeys: ['name', 'address', 'city', 'email'],
  searchPlaceholder: 'Tìm cụm rạp, địa chỉ...',
  createTo: '/admin/branches/create',
  createLabel: 'Thêm cụm rạp',
  createPermission: PERMISSIONS.BRANCH_CREATE,
  detailPath: branchDetailPath,
  editPath: branchEditPath,
  editPermission: PERMISSIONS.BRANCH_UPDATE,
  filters: [
    {
      name: 'city',
      label: 'Tỉnh/thành',
      field: 'city',
      options: valueOptions(
        [...new Set(branches.map((branch) => branch.city))],
        'Tất cả tỉnh/thành',
      ),
    },
    { name: 'status', label: 'Trạng thái', options: statusOptions(['active', 'paused']) },
  ],
  columns: ({ label }) => [
    {
      key: 'name',
      header: 'Cụm rạp',
      cell: (row) => (
        <div>
          <p className="font-medium text-neutral-900">{label(row)}</p>
          <p className="mt-0.5 line-clamp-1 text-xs text-neutral-500">{row.address}</p>
        </div>
      ),
    },
    {
      key: 'city',
      header: 'Thành phố',
      cell: (row) => <span className="text-neutral-600">{row.city}</span>,
    },
    { key: 'rooms', header: 'Phòng chiếu', cell: (row) => `${row.rooms} phòng` },
    { key: 'status', header: 'Trạng thái', cell: (row) => <StatusBadge status={row.status} /> },
    { key: 'updatedAt', header: 'Cập nhật', cell: (row) => formatDate(row.updatedAt) },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: (row) => (
        <RowActions
          row={row}
          detailPath={branchDetailPath}
          editPath={branchEditPath}
          editPermission={PERMISSIONS.BRANCH_UPDATE}
          domain="branches"
          deletePermission={PERMISSIONS.BRANCH_DELETE}
          label={label}
        />
      ),
    },
  ],
});
