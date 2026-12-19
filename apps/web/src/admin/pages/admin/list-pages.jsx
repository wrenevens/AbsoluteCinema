import { adminApi } from '@/admin/api';
import { useQueryClient } from '@tanstack/react-query';
import { refreshCatalog } from '@/admin/api/catalog-queries';
import { useToast } from '@/admin/components/feedback/toast';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Pencil, Plus } from 'lucide-react';
import { PermissionGate, useAuth } from '@/admin/app/auth-context';
import { PERMISSIONS } from '@/admin/app/permissions';
import { DataTable } from '@/admin/components/data-table/data-table';
import { Pagination } from '@/admin/components/list/pagination';
import { useListParams } from '@/admin/components/list/use-list-params';
import { useAdminCatalog } from '@/admin/api/catalog-context';
import { formatCurrency, formatDate } from '@/admin/lib/format';
import { paginate } from '@/admin/lib/pagination';
import { ListTemplate } from '@/admin/templates';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { CatalogFormDialog } from './form-pages';

const linkClass =
  'rounded-md p-1.5 text-neutral-500 transition-colors duration-150 hover:bg-neutral-100 hover:text-primary-600';

function valueOptions(values, allLabel) {
  return [{ value: 'all', label: allLabel }, ...values.map((value) => ({ value, label: value }))];
}

function CreateButton({ to, dialogDomain, label, permission }) {
  if (!to && !dialogDomain) return null;
  const className =
    'inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-medium text-white shadow-sm transition-colors duration-150 hover:bg-primary-700 active:bg-primary-800';
  const content = (
    <>
      <Plus size={16} aria-hidden="true" />
      {label}
    </>
  );
  return (
    <PermissionGate permission={permission}>
      {dialogDomain ? (
        <CatalogFormDialog
          domain={dialogDomain}
          trigger={
            <button type="button" className={className}>
              {content}
            </button>
          }
        />
      ) : (
        <Link to={to} className={className}>
          {content}
        </Link>
      )}
    </PermissionGate>
  );
}

function RowActions({
  row,
  detailPath,
  editPath,
  editInDialog,
  editPermission,
  label,
  domain,
  deletePermission,
}) {
  const client = useQueryClient();
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  async function remove() {
    setBusy(true);
    try {
      await adminApi[domain].remove(row.id);
      push('Đã xóa bản ghi.');
      await refreshCatalog(client, domain, row.branchId).catch(() =>
        push('Bản ghi đã xóa. Tải lại trang để cập nhật danh sách.', 'warning'),
      );
    } catch (error) {
      push(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex justify-end gap-1">
      {domain && (
        <PermissionGate permission={deletePermission}>
          <ConfirmationDialog
            trigger={
              <button type="button" disabled={busy} className={linkClass}>
                Xóa
              </button>
            }
            title={`Xóa ${label(row)}?`}
            confirmLabel="Xác nhận xóa"
            destructive
            onConfirm={remove}
          />
        </PermissionGate>
      )}
      {detailPath ? (
        <Link to={detailPath(row)} aria-label={`Xem chi tiết ${label(row)}`} className={linkClass}>
          <Eye size={16} aria-hidden="true" />
        </Link>
      ) : null}
      {(editInDialog || editPath) && (
        <PermissionGate permission={editPermission}>
          {editInDialog ? (
            <CatalogFormDialog
              domain={domain}
              record={row}
              trigger={
                <button type="button" aria-label={`Chỉnh sửa ${label(row)}`} className={linkClass}>
                  <Pencil size={16} aria-hidden="true" />
                </button>
              }
            />
          ) : (
            <Link to={editPath(row)} aria-label={`Chỉnh sửa ${label(row)}`} className={linkClass}>
              <Pencil size={16} aria-hidden="true" />
            </Link>
          )}
        </PermissionGate>
      )}
    </div>
  );
}

function createListPage(config) {
  return function ConfiguredListPage() {
    const { isBranchScoped } = useAuth();
    const catalog = useAdminCatalog();
    const rows = catalog[config.domain];
    const { params, search, page, update, setSearch, setPage } = useListParams();
    const filters = (config.filters ?? [])
      .filter((filter) => !(isBranchScoped && filter.name === 'branch'))
      .map((filter) => {
        const options = filter.options(catalog);
        const selected = params.get(filter.name);
        const value = options.some((option) => option.value === selected) ? selected : 'all';
        return { ...filter, options, value };
      });

    const keyword = search.trim().toLocaleLowerCase('vi-VN');
    const filteredRows = rows.filter((row) => {
      const matchesQuery =
        !keyword ||
        (config.searchKeys ?? []).some((key) =>
          String(row[key] ?? '')
            .toLocaleLowerCase('vi-VN')
            .includes(keyword),
        );

      const matchesFilters = filters.every((filter) => {
        if (filter.value === 'all') return true;
        const raw = filter.get ? filter.get(row) : row[filter.field ?? filter.name];
        const value = Array.isArray(raw) ? raw : [raw];
        return value.map(String).includes(filter.value);
      });

      return matchesQuery && matchesFilters;
    });

    const pageSize = config.pageSize ?? 8;
    const visiblePage = Math.min(page, Math.max(1, Math.ceil(filteredRows.length / pageSize)));
    useEffect(() => {
      if (visiblePage !== page) setPage(visiblePage, { replace: true });
    }, [page, visiblePage, setPage]);
    const visibleRows = paginate(filteredRows, visiblePage, pageSize);
    const columns = config.columns({
      label: config.label ?? ((row) => row.name ?? row.title ?? row.code ?? row.id),
    });

    return (
      <ListTemplate
        title={config.title}
        description={config.description}
        search={{
          value: search,
          onChange: setSearch,
          placeholder: config.searchPlaceholder,
          label: `Tìm kiếm ${config.title.toLowerCase()}`,
        }}
        filters={filters.map((filter) => ({
          ...filter,
          onChange: (value) => update({ [filter.name]: value === 'all' ? null : value }),
        }))}
        actions={
          <>
            {config.headerActions}
            <CreateButton
              to={config.createTo}
              dialogDomain={config.dialogDomain}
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
          page={visiblePage}
          pageSize={pageSize}
          total={filteredRows.length}
          onPageChange={setPage}
        />
      </ListTemplate>
    );
  };
}

const movieDetailPath = (row) => `/admin/movies/${row.id}`;
const branchDetailPath = (row) => `/admin/branches/${row.id}`;
const roomDetailPath = (row) => `/admin/rooms/${row.id}`;
const roomEditPath = (row) => `/admin/rooms/${row.id}/edit`;

export const MoviesPage = createListPage({
  title: 'Phim',
  description: 'Quản lý thông tin phim, poster và trailer.',
  domain: 'movies',
  pageSize: 5,
  searchKeys: ['title', 'director', 'cast'],
  searchPlaceholder: 'Tìm theo tên phim, đạo diễn, diễn viên...',
  dialogDomain: 'movies',
  createLabel: 'Thêm phim',
  createPermission: PERMISSIONS.MOVIE_CREATE,
  detailPath: movieDetailPath,
  editPermission: PERMISSIONS.MOVIE_UPDATE,
  filters: [
    {
      name: 'genre',
      label: 'Thể loại',
      field: 'genreIds',
      options: ({ genres }) => [
        { value: 'all', label: 'Tất cả thể loại' },
        ...genres.map(({ id, name }) => ({ value: id, label: name })),
      ],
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
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: (row) => (
        <RowActions
          row={row}
          detailPath={movieDetailPath}
          editInDialog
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
  domain: 'genres',
  searchKeys: ['name'],
  searchPlaceholder: 'Tìm thể loại...',
  dialogDomain: 'genres',
  createLabel: 'Thêm thể loại',
  createPermission: PERMISSIONS.GENRE_CREATE,
  columns: ({ label }) => [
    {
      key: 'name',
      header: 'Tên thể loại',
      cell: (row) => <span className="font-medium text-neutral-900">{label(row)}</span>,
    },
    { key: 'movieCount', header: 'Số phim', cell: (row) => row.movieCount },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: (row) => (
        <RowActions
          row={row}
          editInDialog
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
  description: 'Quản lý phòng chiếu, kích thước sơ đồ ghế của từng cụm rạp.',
  domain: 'rooms',
  searchKeys: ['name', 'branch'],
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
      field: 'branchId',
      options: ({ branches }) => [
        { value: 'all', label: 'Tất cả cụm rạp' },
        ...branches.map(({ id, name }) => ({ value: id, label: name })),
      ],
    },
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
    { key: 'seatMap', header: 'Kích thước (hàng × cột)', cell: (row) => row.seatMap },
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

export const PricingPage = createListPage({
  title: 'Bảng giá vé',
  description: 'Thiết lập giá theo loại ghế, định dạng phim.',
  domain: 'pricingRules',
  searchKeys: ['name', 'seatType', 'format'],
  searchPlaceholder: 'Tìm bảng giá, loại ghế...',
  filters: [
    {
      name: 'format',
      label: 'Định dạng',
      options: ({ pricingRules }) =>
        valueOptions([...new Set(pricingRules.map((rule) => rule.format))], 'Tất cả định dạng'),
    },
    {
      name: 'seatType',
      label: 'Loại ghế',
      options: ({ pricingRules }) =>
        valueOptions([...new Set(pricingRules.map((rule) => rule.seatType))], 'Tất cả loại ghế'),
    },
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

export const BranchListPage = createListPage({
  title: 'Cụm rạp',
  description: 'Quản lý cụm rạp, địa điểm và thông tin liên hệ.',
  domain: 'branches',
  searchKeys: ['name', 'address', 'city', 'phone'],
  searchPlaceholder: 'Tìm cụm rạp, địa chỉ...',
  dialogDomain: 'branches',
  createLabel: 'Thêm cụm rạp',
  createPermission: PERMISSIONS.BRANCH_CREATE,
  detailPath: branchDetailPath,
  editPermission: PERMISSIONS.BRANCH_UPDATE,
  filters: [
    {
      name: 'city',
      label: 'Tỉnh/thành',
      field: 'city',
      options: ({ branches }) =>
        valueOptions([...new Set(branches.map((branch) => branch.city))], 'Tất cả tỉnh/thành'),
    },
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
    { key: 'createdAt', header: 'Ngày tạo', cell: (row) => formatDate(row.createdAt) },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: (row) => (
        <RowActions
          row={row}
          detailPath={branchDetailPath}
          editInDialog
          editPermission={PERMISSIONS.BRANCH_UPDATE}
          domain="branches"
          deletePermission={PERMISSIONS.BRANCH_DELETE}
          label={label}
        />
      ),
    },
  ],
});
