import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { Link, useLoaderData, useNavigate, useParams, useSearchParams } from 'react-router';
import { z } from 'zod';
import { request, requestPage } from '@/admin/api/http-client';
import { cinemaShowtimePage, cinemaShowtimes, showtimeKey } from '@/admin/api/showtime-queries';
import { useAdminCatalog } from '@/admin/api/catalog-context';
import { PermissionGate, useAuth } from '@/admin/app/auth-context';
import { PERMISSIONS } from '@/admin/app/permissions';
import { DataTable } from '@/admin/components/data-table/data-table';
import { Pagination } from '@/admin/components/list/pagination';
import { useToast } from '@/admin/components/feedback/toast';
import { ShowtimeDateTimeField } from '@/admin/components/forms/showtime-date-time-field';
import { Button } from '@/admin/components/ui/button';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { YearCalendar, todayInCinema } from '@/components/YearCalendar';
import { formatDate, formatTime } from '@/admin/lib/format';
import { applyFormErrors, localizeFieldIssues } from '@/admin/lib/form-errors';
import {
  formatShowtimeInput,
  fromVietnamDateTime,
  nextShowtimeStatus,
  parseShowtimeInput,
  showtimeCollection,
  showtimeEndInput,
  showtimeSaveError,
  showtimeStatuses,
  toVietnamDateTime,
} from '@/admin/lib/showtimes';
import { DetailTemplate, FormTemplate, ListTemplate } from '@/admin/templates';
import { AdminFormFields } from './form-pages';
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
  const [date, setDate] = useState(todayInCinema);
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
    {
      key: 'status',
      header: 'Trạng thái',
      cell: (row) => showtimeStatuses[row.status] ?? 'Không xác định',
    },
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
      {calendar && <YearCalendar selected={date} onSelect={setDate} />}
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
  const { branchId } = useAuth();
  const { cinema: requested } = useLoaderData();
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

export function showtimeCinemaLoader({ request }) {
  const parsed = z.uuid().safeParse(new URL(request.url).searchParams.get('cinema'));
  return { cinema: parsed.success ? parsed.data : null };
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
  const canCancel = ['draft', 'scheduled', 'on_sale'].includes(row.status);
  const transition = useMutation({
    mutationFn: (status) =>
      request(`${showtimeCollection(row.cinemaId)}/${row.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: (updated) => {
      push(
        updated.status === 'cancelled'
          ? 'Đã hủy suất chiếu.'
          : 'Đã cập nhật trạng thái suất chiếu.',
      );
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
        { label: 'Trạng thái', value: showtimeStatuses[row.status] ?? 'Không xác định' },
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
            <ConfirmationDialog
              trigger={
                <Button type="button" disabled={transition.isPending}>
                  {showtimeStatuses[next]}
                </Button>
              }
              title="Đổi trạng thái suất chiếu?"
              description={`Trạng thái mới là ${showtimeStatuses[next].toLowerCase()}.`}
              onConfirm={() => transition.mutate(next)}
            />
          )}
          {canCancel && (
            <ConfirmationDialog
              trigger={
                <Button type="button" variant="destructive" disabled={transition.isPending}>
                  Hủy suất chiếu
                </Button>
              }
              title="Hủy suất chiếu?"
              description="Khách sẽ không thể chọn suất chiếu này sau khi hủy."
              confirmLabel="Xác nhận hủy"
              destructive
              onConfirm={() => transition.mutate('cancelled')}
            />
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
  if (!id) return <ShowtimeForm key={cinemaId ?? 'create'} initialCinema={cinemaId} />;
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

const formats = ['2D', '3D', 'IMAX'];
const localDateTime = (message) =>
  z
    .string()
    .transform(parseShowtimeInput)
    .pipe(
      z.iso
        .datetime({ local: true, precision: -1, error: message })
        .refine((value) => value.length === 16 && !value.startsWith('0000'), { message }),
    );
const showtimeFields = z.strictObject({
  auditoriumId: z.uuid({ error: 'Chọn phòng chiếu.' }),
  movieId: z.uuid({ error: 'Chọn phim.' }),
  startsAt: localDateTime('Nhập ngày giờ bắt đầu theo dd/MM/yyyy HH:mm.'),
  endsAt: localDateTime('Nhập ngày giờ kết thúc theo dd/MM/yyyy HH:mm.'),
  format: z.enum(formats, { error: 'Chọn định dạng chiếu.' }),
});

function ShowtimeForm({ record, initialCinema }) {
  const { branches, movies, rooms } = useAdminCatalog();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { push } = useToast();
  const [cinema, setCinema] = useState(initialCinema ?? branches[0]?.id ?? '');
  const values = {
    auditoriumId: record?.auditoriumId ?? '',
    movieId: record?.movieId ?? '',
    startsAt: record ? formatShowtimeInput(toVietnamDateTime(record.startsAt)) : '',
    endsAt: record ? formatShowtimeInput(toVietnamDateTime(record.endsAt)) : '',
    format: record?.format ?? '2D',
  };
  const schedule = showtimeFields
    .transform((data) => ({
      ...data,
      startsAt:
        record && data.startsAt === parseShowtimeInput(values.startsAt)
          ? record.startsAt
          : fromVietnamDateTime(data.startsAt),
      endsAt:
        record && data.endsAt === parseShowtimeInput(values.endsAt)
          ? record.endsAt
          : fromVietnamDateTime(data.endsAt),
    }))
    .refine(({ startsAt, endsAt }) => Date.parse(endsAt) > Date.parse(startsAt), {
      path: ['endsAt'],
      message: 'Giờ kết thúc phải sau giờ bắt đầu.',
    });
  const {
    control,
    getValues,
    register,
    resetField,
    setError,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: values, resolver: zodResolver(schedule) });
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
      name: 'format',
      label: 'Định dạng',
      required: true,
      options: formats.map((value) => [value, value]),
    },
  ];

  function suggestEnd(start, movieId) {
    const parsed = showtimeFields.shape.startsAt.safeParse(start);
    const duration = movies.find((movie) => movie.id === movieId)?.duration;
    const suggested = parsed.success ? showtimeEndInput(parsed.data, duration) : '';
    if (suggested && suggested !== getValues('endsAt')) {
      setValue('endsAt', suggested, {
        shouldDirty: true,
        shouldValidate: Boolean(errors.endsAt),
      });
    }
  }

  async function save(input) {
    if (isSubmitting) return;
    try {
      const collection = showtimeCollection(cinema);
      const saved = await request(record ? `${collection}/${record.id}` : collection, {
        method: record ? 'PUT' : 'POST',
        body: JSON.stringify(input),
      });
      void client.invalidateQueries({ queryKey: showtimeKey });
      push('Đã lưu suất chiếu.');
      navigate(showtimeLink(saved));
    } catch (error) {
      const message = showtimeSaveError(error);
      const details =
        error?.code === 'SHOWTIME_OVERLAP'
          ? [{ field: 'startsAt', message }]
          : localizeFieldIssues(error?.details, {
              auditoriumId: 'Chọn phòng chiếu hợp lệ.',
              movieId: 'Chọn phim hợp lệ.',
              startsAt: 'Kiểm tra ngày giờ bắt đầu.',
              endsAt: 'Kiểm tra ngày giờ kết thúc.',
              format: 'Chọn định dạng chiếu hợp lệ.',
            });
      applyFormErrors(setError, showtimeFields.shape, details, message);
    }
  }

  if (!cinema)
    return <DetailTemplate title="Cần có cụm rạp trước khi tạo suất chiếu" backTo={path} />;
  return (
    <FormTemplate
      title={record ? 'Chỉnh sửa suất chiếu' : 'Tạo suất chiếu'}
      backTo={`${path}?cinema=${cinema}`}
      isSubmitting={isSubmitting}
      onSubmit={handleSubmit(save)}
      sections={[
        {
          title: 'Thông tin lịch chiếu',
          description: 'Nhập ngày/tháng/năm và giờ 24 tiếng theo giờ Việt Nam.',
          children: (
            <>
              <label className="grid gap-2 text-sm">
                Cụm rạp
                <select
                  className="h-10 rounded-lg border border-neutral-200 bg-white px-2"
                  value={cinema}
                  disabled={Boolean(record) || branches.length < 2 || isSubmitting}
                  onChange={(event) => {
                    setCinema(event.target.value);
                    resetField('auditoriumId');
                  }}
                >
                  {branches.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <AdminFormFields
                register={(name) =>
                  register(
                    name,
                    name === 'movieId'
                      ? {
                          onChange: (event) =>
                            suggestEnd(getValues('startsAt'), event.target.value),
                        }
                      : undefined,
                  )
                }
                fields={fields}
                disabled={isSubmitting}
                errors={Object.fromEntries(fields.map(({ name }) => [name, errors[name]?.message]))}
              />
              <Controller
                control={control}
                name="startsAt"
                render={({ field, fieldState }) => (
                  <ShowtimeDateTimeField
                    label="Bắt đầu (giờ Việt Nam)"
                    pickerLabel="Chọn ngày bắt đầu"
                    field={{
                      ...field,
                      onChange: (value) => {
                        field.onChange(value);
                        suggestEnd(value, getValues('movieId'));
                      },
                    }}
                    error={fieldState.error?.message}
                    disabled={isSubmitting}
                  />
                )}
              />
              <Controller
                control={control}
                name="endsAt"
                render={({ field, fieldState }) => (
                  <ShowtimeDateTimeField
                    label="Kết thúc (giờ Việt Nam)"
                    pickerLabel="Chọn ngày kết thúc"
                    field={field}
                    error={fieldState.error?.message}
                    disabled={isSubmitting}
                  />
                )}
              />
            </>
          ),
        },
      ]}
    >
      {errors.root?.server && (
        <p role="alert" className="text-error">
          {errors.root.server.message}
        </p>
      )}
    </FormTemplate>
  );
}
