import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { request, requestPage } from '@/admin/api/http-client';
import { cinemaShowtimePage, cinemaShowtimes, showtimeKey } from '@/admin/api/showtime-queries';
import { useAdminCatalog } from '@/admin/api/catalog-context';
import { PermissionGate, useAuth } from '@/admin/app/auth-context';
import { PERMISSIONS } from '@/admin/app/permissions';
import { DataTable } from '@/admin/components/data-table/data-table';
import { Pagination } from '@/admin/components/list/pagination';
import { useToast } from '@/admin/components/feedback/toast';
import { Button } from '@/admin/components/ui/button';
import { Input } from '@/admin/components/ui/input';
import { formatDate, formatTime } from '@/admin/lib/format';
import {
  fromVietnamDateTime,
  nextShowtimeStatus,
  showtimeCollection,
  showtimeSaveError,
  showtimeStatuses,
  toVietnamDateTime,
} from '@/admin/lib/showtimes';
import { DetailTemplate, FormTemplate, ListTemplate } from '@/admin/templates';
import { AdminFormFields, readFormFields } from './form-pages';
import { CoreData } from './core-data';

const path = '/admin/showtimes';
const pageSize = 20;
const movieName = (movies, row) =>
  movies.find((movie) => movie.id === row.movieId)?.title ?? row.movieTitle ?? 'Phim đã xóa';
const roomName = (rooms, row) =>
  rooms.find((room) => room.id === row.auditoriumId)?.name ?? row.auditoriumName ?? '—';
const canEdit = (row) => ['draft', 'scheduled'].includes(row.status);

function showtimeLink(row, suffix = '') {
  return `${path}/${row.id}${suffix}?cinema=${row.cinemaId}`;
}

export function ShowtimesPage({ calendar = false }) {
  const { branches, movies, rooms } = useAdminCatalog();
  const { cinemaId } = useParams();
  const { branchId } = useAuth();
  const [params, setParams] = useSearchParams();
  const managedCinema = params.get('cinema') ?? cinemaId;
  const selected =
    branchId ??
    (branches.some((item) => item.id === managedCinema) ? managedCinema : branches[0]?.id);
  const [page, setPage] = useState(1);
  const [date, setDate] = useState(() => toVietnamDateTime(Date.now()).slice(0, 10));
  const query = useQuery(
    calendar ? cinemaShowtimes(selected) : cinemaShowtimePage(selected, page, pageSize),
  );
  const columns = [
    { key: 'movie', header: 'Phim', cell: (row) => movieName(movies, row) },
    {
      key: 'start',
      header: 'Bắt đầu',
      cell: (row) => `${formatDate(row.startsAt)} · ${formatTime(row.startsAt)}`,
    },
    {
      key: 'end',
      header: 'Kết thúc',
      cell: (row) => `${formatDate(row.endsAt)} · ${formatTime(row.endsAt)}`,
    },
    { key: 'room', header: 'Phòng', cell: (row) => roomName(rooms, row) },
    { key: 'format', header: 'Định dạng' },
    { key: 'status', header: 'Trạng thái', cell: (row) => showtimeStatuses[row.status] },
    {
      key: 'actions',
      header: 'Thao tác',
      cell: (row) => (
        <Button variant="secondary" size="sm" asChild>
          <Link to={showtimeLink(row)}>Chi tiết</Link>
        </Button>
      ),
    },
  ];

  return (
    <ListTemplate
      title={calendar ? 'Lịch chiếu' : 'Suất chiếu'}
      description={
        calendar
          ? 'Lịch theo ngày tại cụm rạp, giờ Việt Nam.'
          : 'Lập lịch và cập nhật trạng thái suất chiếu.'
      }
      filters={[
        {
          name: 'cinema',
          label: 'Cụm rạp',
          value: selected ?? '',
          options: branches.map(({ id, name }) => ({ value: id, label: name })),
          onChange: (value) => {
            setPage(1);
            setParams({ cinema: value });
          },
        },
      ]}
      actions={
        selected && (
          <PermissionGate permission={PERMISSIONS.SHOWTIME_CREATE}>
            <Button asChild>
              <Link to={`${path}/create?cinema=${selected}`}>Tạo suất chiếu</Link>
            </Button>
          </PermissionGate>
        )
      }
    >
      {calendar && (
        <label className="mb-3 grid max-w-xs gap-1 text-sm">
          Ngày chiếu
          <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </label>
      )}
      {selected ? (
        <CoreData query={query}>
          {(data) => {
            const rows = calendar
              ? data
                  .filter((row) => toVietnamDateTime(row.startsAt).startsWith(`${date}T`))
                  .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
              : data.items;
            return (
              <>
                <DataTable columns={columns} rows={rows} emptyMessage="Chưa có suất chiếu." />
                {!calendar && (
                  <Pagination
                    page={page}
                    pageSize={pageSize}
                    total={data.meta.totalItems}
                    onPageChange={setPage}
                  />
                )}
              </>
            );
          }}
        </CoreData>
      ) : (
        <p>Chưa có cụm rạp.</p>
      )}
    </ListTemplate>
  );
}

async function findShowtime(cinemaId, id, signal) {
  const collection = showtimeCollection(cinemaId);
  for (let page = 1; ; page++) {
    const result = await requestPage(collection, { page, limit: 100 }, signal);
    const row = result.items.find((item) => item.id === id);
    if (row) return row;
    if (page >= result.meta.totalPages) return null;
  }
}

function useShowtimeRecord() {
  const { branches } = useAdminCatalog();
  const { id } = useParams();
  const [params] = useSearchParams();
  const { branchId } = useAuth();
  const requested = params.get('cinema');
  const cinemaId = branchId ?? (branches.some((item) => item.id === requested) ? requested : null);
  const query = useQuery({
    queryKey: [...showtimeKey, 'record', cinemaId, id],
    enabled: Boolean(id),
    queryFn: async ({ signal }) => {
      for (const cinema of cinemaId ? [cinemaId] : branches.map((item) => item.id)) {
        const row = await findShowtime(cinema, id, signal);
        if (row) return row;
      }
      return null;
    },
  });
  return { query, cinemaId, id };
}

export function ShowtimeDetailPage() {
  const { query } = useShowtimeRecord();
  return (
    <CoreData query={query}>
      {(row) =>
        row ? (
          <ShowtimeDetail row={row} />
        ) : (
          <DetailTemplate title="Không tìm thấy suất chiếu" backTo={path} />
        )
      }
    </CoreData>
  );
}

function ShowtimeDetail({ row }) {
  const { branches, movies, rooms } = useAdminCatalog();
  const client = useQueryClient();
  const { push } = useToast();
  const next = nextShowtimeStatus[row.status];
  const transition = useMutation({
    mutationFn: () =>
      request(`${showtimeCollection(row.cinemaId)}/${row.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      }),
    onSuccess: () => {
      push('Đã cập nhật trạng thái suất chiếu.');
      return client.invalidateQueries({ queryKey: showtimeKey });
    },
  });

  return (
    <DetailTemplate
      title={movieName(movies, row)}
      backTo={`${path}?cinema=${row.cinemaId}`}
      profile={[
        { label: 'Cụm rạp', value: branches.find((branch) => branch.id === row.cinemaId)?.name },
        { label: 'Phòng', value: roomName(rooms, row) },
        { label: 'Định dạng', value: row.format },
        { label: 'Trạng thái', value: showtimeStatuses[row.status] },
        { label: 'Bắt đầu', value: `${formatDate(row.startsAt)} · ${formatTime(row.startsAt)}` },
        { label: 'Kết thúc', value: `${formatDate(row.endsAt)} · ${formatTime(row.endsAt)}` },
      ]}
      actions={
        <PermissionGate permission={PERMISSIONS.SHOWTIME_UPDATE}>
          {canEdit(row) && (
            <Button asChild variant="secondary">
              <Link to={showtimeLink(row, '/edit')}>Chỉnh sửa</Link>
            </Button>
          )}
          {next && (
            <Button
              onClick={() => {
                if (
                  window.confirm(
                    `Chuyển suất chiếu sang trạng thái ${showtimeStatuses[next].toLowerCase()}?`,
                  )
                )
                  transition.mutate();
              }}
              disabled={transition.isPending}
            >
              {showtimeStatuses[next]}
            </Button>
          )}
        </PermissionGate>
      }
    >
      {transition.isError && (
        <p role="alert" className="text-error">
          {showtimeSaveError(transition.error)}
        </p>
      )}
    </DetailTemplate>
  );
}

export function ShowtimeFormPage() {
  const { query, cinemaId, id } = useShowtimeRecord();
  if (!id) return <ShowtimeForm initialCinema={cinemaId} />;
  return (
    <CoreData query={query}>
      {(record) =>
        record && canEdit(record) ? (
          <ShowtimeForm key={record.id} record={record} initialCinema={record.cinemaId} />
        ) : (
          <DetailTemplate
            title={record ? 'Suất chiếu không còn chỉnh sửa được' : 'Không tìm thấy suất chiếu'}
            backTo={path}
          />
        )
      }
    </CoreData>
  );
}

function ShowtimeForm({ record, initialCinema }) {
  const { branches, movies, rooms } = useAdminCatalog();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { push } = useToast();
  const [cinema, setCinema] = useState(initialCinema ?? branches[0]?.id ?? '');
  const [error, setError] = useState('');
  const fields = [
    {
      name: 'auditoriumId',
      label: 'Phòng chiếu',
      required: true,
      options: rooms.filter((room) => room.branchId === cinema).map(({ id, name }) => [id, name]),
    },
    {
      name: 'movieId',
      label: 'Phim',
      required: true,
      options: movies.map(({ id, title }) => [id, title]),
    },
    {
      name: 'startsAt',
      label: 'Bắt đầu (giờ Việt Nam)',
      type: 'datetime-local',
      required: true,
      max: '9999-12-31T23:59',
    },
    {
      name: 'endsAt',
      label: 'Kết thúc (giờ Việt Nam)',
      type: 'datetime-local',
      required: true,
      max: '9999-12-31T23:59',
    },
    {
      name: 'format',
      label: 'Định dạng',
      required: true,
      options: ['2D', '3D', 'IMAX'].map((value) => [value, value]),
      initial: '2D',
    },
  ];
  const values = record && {
    ...record,
    startsAt: toVietnamDateTime(record.startsAt),
    endsAt: toVietnamDateTime(record.endsAt),
  };
  const save = useMutation({
    mutationFn: (input) =>
      request(record ? `${showtimeCollection(cinema)}/${record.id}` : showtimeCollection(cinema), {
        method: record ? 'PUT' : 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: (saved) => {
      void client.invalidateQueries({ queryKey: showtimeKey });
      push('Đã lưu suất chiếu.');
      navigate(showtimeLink(saved));
    },
  });

  if (!cinema)
    return <DetailTemplate title="Cần có cụm rạp trước khi tạo suất chiếu" backTo={path} />;
  return (
    <FormTemplate
      title={record ? 'Chỉnh sửa suất chiếu' : 'Tạo suất chiếu'}
      backTo={`${path}?cinema=${cinema}`}
      isSubmitting={save.isPending}
      onSubmit={(event) => {
        event.preventDefault();
        if (save.isPending || !event.currentTarget.reportValidity()) return;
        const data = readFormFields(fields, event.currentTarget);
        const startsAt =
          record && data.startsAt === values.startsAt
            ? record.startsAt
            : fromVietnamDateTime(data.startsAt);
        const endsAt =
          record && data.endsAt === values.endsAt
            ? record.endsAt
            : fromVietnamDateTime(data.endsAt);
        if (Date.parse(endsAt) <= Date.parse(startsAt)) {
          setError('Giờ kết thúc phải sau giờ bắt đầu.');
          return;
        }
        setError('');
        save.mutate({ ...data, startsAt, endsAt });
      }}
      sections={[
        {
          title: 'Thông tin lịch chiếu',
          children: (
            <>
              <label className="grid gap-2 text-sm">
                Cụm rạp
                <select
                  className="h-10 rounded-lg border border-neutral-200 bg-white px-2"
                  value={cinema}
                  disabled={Boolean(record) || branches.length < 2 || save.isPending}
                  onChange={(event) => setCinema(event.target.value)}
                >
                  {branches.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <AdminFormFields key={cinema} record={values} fields={fields} />
            </>
          ),
        },
      ]}
    >
      {(error || save.isError) && (
        <p role="alert" className="text-error">
          {error || showtimeSaveError(save.error)}
        </p>
      )}
    </FormTemplate>
  );
}
