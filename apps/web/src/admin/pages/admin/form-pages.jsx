import { adminApi } from '@/admin/api';
import { useAdminData } from '@/admin/api/provider';
const httpMode = adminApi.source === 'http';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/admin/app/auth-context';
import { FormField } from '@/admin/components/forms/form-field';
import { useToast } from '@/admin/components/feedback/toast';
import {
  SeatLayoutEditor,
  SeatLayoutSizeForm,
} from '@/admin/components/seat-map/seat-layout-editor';
import { Card } from '@/admin/components/ui/card';
import { Input, Select } from '@/admin/components/ui/input';
import { Textarea } from '@/admin/components/ui/textarea';
import {
  countSeats,
  createSeatLayout,
  formatSeatMap,
  getRoomLayout,
  nextRoomId,
  normalizeDimensions,
  saveRoomLayout,
} from '@/admin/api/dataset';
import { FormTemplate, PageShell } from '@/admin/templates';
import { canEditShowtime, showtimeSaveError, toCinemaDateTime } from '@/admin/lib/showtimes';
import {
  branches,
  cities,
  combos,
  concessions,
  customers,
  employees,
  genres,
  movies,
  persistRoom,
  pricingRules,
  rooms,
  showtimes,
  surcharges,
} from '@/admin/api/dataset';

const secondaryClass =
  'inline-flex h-10 items-center justify-center rounded-lg border border-neutral-200 bg-white px-4 text-sm font-medium text-neutral-800 shadow-sm transition-colors duration-150 hover:bg-neutral-50 active:bg-neutral-100';

function CancelLink({ to }) {
  return (
    <Link to={to} className={secondaryClass}>
      Hủy
    </Link>
  );
}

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
        <Link to={backTo} className={`mt-4 ${secondaryClass} inline-flex`}>
          Quay lại danh sách
        </Link>
      </div>
    </PageShell>
  );
}

const movieSchema = z.object({
  title: z.string().trim().min(3, 'Tên phim phải có ít nhất 3 ký tự.'),
  duration: z.coerce
    .number({ error: 'Thời lượng phải là số.' })
    .int()
    .min(1, 'Thời lượng phải lớn hơn 0.'),
  director: z.string().trim().min(2, 'Vui lòng nhập đạo diễn.'),
  cast: z.string().trim().min(2, 'Vui lòng nhập diễn viên.'),
  genre: z.string().min(1, 'Vui lòng chọn thể loại.'),
  releaseDate: z.string().min(1, 'Vui lòng chọn ngày khởi chiếu.'),
  language: z.string().min(1, 'Vui lòng chọn ngôn ngữ.'),
  rating: z.string().min(1, 'Vui lòng chọn độ tuổi.'),
  status: z.enum(['showing', 'upcoming', 'ended']),
  description: z.string().trim().min(10, 'Mô tả phải có ít nhất 10 ký tự.'),
  trailer: z
    .string()
    .trim()
    .max(2048)
    .refine((value) => !value || z.httpUrl().safeParse(value).success, {
      message: 'Vui lòng nhập đường dẫn trailer hợp lệ.',
    }),
});

export function MovieFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { push } = useToast();
  const { reload } = useAdminData();
  const isEdit = Boolean(id);
  const record = movies.find((movie) => movie.id === id);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(movieSchema),
    defaultValues: {
      title: record?.title ?? '',
      duration: record?.duration ?? 120,
      director: record?.director ?? '',
      cast: record?.cast ?? '',
      genre: record?.genres[0] ?? genres[0]?.name ?? '',
      releaseDate: record?.releaseDate ?? '2026-11-27',
      language: record?.language ?? 'Tiếng Việt',
      rating: record?.rating ?? 'T13',
      status: record?.status ?? 'upcoming',
      description: record?.description ?? '',
      trailer: record?.trailer ?? '',
    },
  });

  if (isEdit && !record) return <MissingRecord label="phim" backTo="/admin/movies" />;

  const onSubmit = async (values) => {
    if (httpMode) {
      try {
        const input = {
          ...values,
          genres: record?.genres.includes(values.genre) ? record.genres : [values.genre],
        };
        if (isEdit) await adminApi.movies.update(id, input);
        else await adminApi.movies.create(input);
        await reload();
      } catch (error) {
        push(error.message, 'error');
        return;
      }
    }
    push(isEdit ? `Đã cập nhật phim “${values.title}”.` : `Đã thêm phim “${values.title}”.`);
    navigate('/admin/movies');
  };

  return (
    <FormTemplate
      title={isEdit ? 'Chỉnh sửa phim' : 'Thêm phim mới'}
      description={
        httpMode
          ? 'Trạng thái phát hành là dữ liệu demo, chưa có trong API phim.'
          : 'Thông tin phim được dùng để lập lịch chiếu và hiển thị trên trang đặt vé.'
      }
      backTo="/admin/movies"
      onSubmit={handleSubmit(onSubmit)}
      submitLabel={isEdit ? 'Lưu thay đổi' : 'Thêm phim'}
      isSubmitting={isSubmitting}
      secondaryActions={<CancelLink to="/admin/movies" />}
      sections={[
        {
          title: 'Thông tin cơ bản',
          description: 'Tên phim, thời lượng và nội dung chính.',
          children: (
            <>
              <FormField
                label="Tên phim"
                htmlFor="movie-title"
                required
                error={errors.title?.message}
              >
                <Input id="movie-title" placeholder="VD: Đại chiến vì sao" {...register('title')} />
              </FormField>
              <FormField
                label="Thời lượng (phút)"
                htmlFor="movie-duration"
                required
                error={errors.duration?.message}
              >
                <Input id="movie-duration" type="number" min={1} {...register('duration')} />
              </FormField>
              <FormField
                label="Đạo diễn"
                htmlFor="movie-director"
                required
                error={errors.director?.message}
              >
                <Input id="movie-director" placeholder="Tên đạo diễn" {...register('director')} />
              </FormField>
              <FormField
                label="Diễn viên"
                htmlFor="movie-cast"
                required
                error={errors.cast?.message}
              >
                <Input id="movie-cast" placeholder="Diễn viên chính" {...register('cast')} />
              </FormField>
              <FormField
                label="Thể loại"
                htmlFor="movie-genre"
                required
                error={errors.genre?.message}
              >
                <Select id="movie-genre" {...register('genre')}>
                  {genres.map((genre) => (
                    <option key={genre.id} value={genre.name}>
                      {genre.name}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField
                label="Ngày khởi chiếu"
                htmlFor="movie-release"
                required
                error={errors.releaseDate?.message}
              >
                <Input id="movie-release" type="date" {...register('releaseDate')} />
              </FormField>
              <FormField
                label="Ngôn ngữ"
                htmlFor="movie-language"
                required
                error={errors.language?.message}
              >
                <Select id="movie-language" {...register('language')}>
                  <option value="Tiếng Việt">Tiếng Việt</option>
                  <option value="Tiếng Anh">Tiếng Anh</option>
                  <option value="Tiếng Hàn">Tiếng Hàn</option>
                </Select>
              </FormField>
              <FormField
                label="Độ tuổi giới hạn"
                htmlFor="movie-rating"
                required
                error={errors.rating?.message}
              >
                <Select id="movie-rating" {...register('rating')}>
                  <option value="P">P</option>
                  <option value="T13">T13</option>
                  <option value="T16">T16</option>
                  <option value="T18">T18</option>
                </Select>
              </FormField>
            </>
          ),
        },
        {
          title: 'Nội dung & phát hành',
          description: 'Mô tả, trailer và trạng thái phát hành.',
          children: (
            <>
              <FormField
                label="Mô tả"
                htmlFor="movie-description"
                required
                className="sm:col-span-2"
                error={errors.description?.message}
              >
                <Textarea
                  id="movie-description"
                  rows={4}
                  placeholder="Tóm tắt nội dung phim..."
                  {...register('description')}
                />
              </FormField>
              <FormField
                label="Link trailer"
                htmlFor="movie-trailer"
                className="sm:col-span-2"
                error={errors.trailer?.message}
                hint="Dùng link video YouTube để phát trailer ngay trên web."
              >
                <Input
                  id="movie-trailer"
                  type="url"
                  placeholder="https://www.youtube.com/watch?v=..."
                  {...register('trailer')}
                />
              </FormField>
              <FormField
                label="Trạng thái"
                htmlFor="movie-status"
                required
                error={errors.status?.message}
              >
                <Select id="movie-status" {...register('status')}>
                  <option value="upcoming">Sắp chiếu</option>
                  <option value="showing">Đang chiếu</option>
                  <option value="ended">Đã kết thúc</option>
                </Select>
              </FormField>
            </>
          ),
        },
      ]}
    />
  );
}

const branchSchema = z.object({
  name: z.string().trim().min(3, 'Tên cụm rạp phải có ít nhất 3 ký tự.'),
  address: z.string().trim().min(10, 'Vui lòng nhập địa chỉ chi tiết.'),
  city: z.string().min(1, 'Vui lòng chọn tỉnh/thành phố.'),
  phone: z.string().trim().min(8, 'Số điện thoại không hợp lệ.'),
  email: z.string().trim().email('Email không hợp lệ.'),
  hours: z.string().trim().min(5, 'Vui lòng nhập giờ hoạt động.'),
  rooms: z.coerce
    .number({ error: 'Số phòng phải là số.' })
    .int()
    .min(1, 'Số phòng phải lớn hơn 0.'),
  status: z.enum(['active', 'paused']),
});

export function BranchFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { push } = useToast();
  const { reload } = useAdminData();
  const isEdit = Boolean(id);
  const record = branches.find((branch) => branch.id === id);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(
      httpMode
        ? branchSchema.extend({
            email: z.string(),
            rooms: z.coerce.number().int().min(0),
            phone: z.string(),
          })
        : branchSchema,
    ),
    defaultValues: {
      name: record?.name ?? '',
      address: record?.address ?? '',
      city: record?.city ?? cities[0],
      phone: record?.phone ?? '',
      email: record?.email ?? '',
      hours: record?.hours ?? '08:00 – 23:30',
      rooms: record?.rooms ?? 1,
      status: record?.status ?? 'active',
    },
  });

  if (isEdit && !record) return <MissingRecord label="cụm rạp" backTo="/admin/branches" />;

  const onSubmit = async (values) => {
    if (httpMode) {
      try {
        if (isEdit) await adminApi.branches.update(id, values);
        else await adminApi.branches.create(values);
        await reload();
      } catch (error) {
        push(error.message, 'error');
        return;
      }
    }
    push(isEdit ? `Đã cập nhật cụm rạp “${values.name}”.` : `Đã thêm cụm rạp “${values.name}”.`);
    navigate('/admin/branches');
  };

  return (
    <FormTemplate
      title={isEdit ? 'Chỉnh sửa cụm rạp' : 'Thêm cụm rạp mới'}
      description={
        httpMode
          ? 'API chỉ lưu tên, địa chỉ, thành phố và điện thoại. Các trường còn lại là demo.'
          : 'Thông tin liên hệ và địa điểm của cụm rạp.'
      }
      backTo="/admin/branches"
      onSubmit={handleSubmit(onSubmit)}
      submitLabel={isEdit ? 'Lưu thay đổi' : 'Thêm cụm rạp'}
      isSubmitting={isSubmitting}
      secondaryActions={<CancelLink to="/admin/branches" />}
      sections={[
        {
          title: 'Thông tin chung',
          children: (
            <>
              <FormField
                label="Tên cụm rạp"
                htmlFor="branch-name"
                required
                className="sm:col-span-2"
                error={errors.name?.message}
              >
                <Input
                  id="branch-name"
                  placeholder="VD: Rạp Đình Nhất - Cơ sở 2"
                  {...register('name')}
                />
              </FormField>
              <FormField
                label="Địa chỉ"
                htmlFor="branch-address"
                required
                className="sm:col-span-2"
                error={errors.address?.message}
              >
                <Input
                  id="branch-address"
                  placeholder="Số nhà, tên đường, phường/quận"
                  {...register('address')}
                />
              </FormField>
              <FormField
                label="Tỉnh/thành phố"
                htmlFor="branch-city"
                required
                error={errors.city?.message}
              >
                <Select id="branch-city" {...register('city')}>
                  {cities.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField
                label="Số phòng chiếu"
                htmlFor="branch-rooms"
                required
                error={errors.rooms?.message}
              >
                <Input id="branch-rooms" type="number" min={1} {...register('rooms')} />
              </FormField>
            </>
          ),
        },
        {
          title: 'Liên hệ & vận hành',
          children: (
            <>
              <FormField
                label="Số điện thoại"
                htmlFor="branch-phone"
                required
                error={errors.phone?.message}
              >
                <Input id="branch-phone" placeholder="028 3830 1234" {...register('phone')} />
              </FormField>
              <FormField
                label="Email"
                htmlFor="branch-email"
                required
                error={errors.email?.message}
              >
                <Input
                  id="branch-email"
                  type="email"
                  placeholder="contact@abscinema.vn"
                  {...register('email')}
                />
              </FormField>
              <FormField
                label="Giờ hoạt động"
                htmlFor="branch-hours"
                required
                error={errors.hours?.message}
              >
                <Input id="branch-hours" placeholder="08:00 – 23:30" {...register('hours')} />
              </FormField>
              <FormField
                label="Trạng thái"
                htmlFor="branch-status"
                required
                error={errors.status?.message}
              >
                <Select id="branch-status" {...register('status')}>
                  <option value="active">Đang hoạt động</option>
                  <option value="paused">Tạm ngưng</option>
                </Select>
              </FormField>
            </>
          ),
        },
      ]}
    />
  );
}

const roomSchema = z.object({
  name: z.string().trim().min(2, 'Tên phòng phải có ít nhất 2 ký tự.'),
  branch: z.string().min(1, 'Vui lòng chọn cụm rạp.'),
  format: z.enum(['2D', '3D', 'IMAX']),
  capacity: z.coerce
    .number({ error: 'Sức chứa phải là số.' })
    .int()
    .min(1, 'Sức chứa phải lớn hơn 0.'),
  seatMap: z.string().min(1, 'Vui lòng chọn sơ đồ ghế.'),
  status: z.enum(['active', 'paused']),
});

export function RoomFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { push } = useToast();
  const { reload } = useAdminData();
  const { branchId, isBranchScoped } = useAuth();
  const isEdit = Boolean(id);
  const record = rooms.find((room) => room.id === id);
  const branchOptions = isBranchScoped
    ? branches.filter((branch) => branch.id === branchId).map((branch) => branch.name)
    : [...new Set(branches.map((branch) => branch.name))];

  const roomId = useMemo(() => id ?? nextRoomId(), [id]);
  const initialLayout = useMemo(() => {
    if (httpMode && record) {
      const [rows, columns] = record.seatMap.split(/\s*[×x]\s*/).map(Number);
      return createSeatLayout(rows, columns);
    }
    return getRoomLayout(roomId);
  }, [roomId]);
  const [layout, setLayout] = useState(initialLayout);
  const [dimensions, setDimensions] = useState({
    rows: String(initialLayout.rows),
    columns: String(initialLayout.columns),
  });
  const [dimensionErrors, setDimensionErrors] = useState({});
  const [layoutReady, setLayoutReady] = useState(isEdit);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(roomSchema),
    defaultValues: {
      name: record?.name ?? '',
      branch: record?.branch ?? branchOptions[0],
      format: record?.format ?? '2D',
      capacity: record?.capacity ?? 80,
      seatMap: record?.seatMap ?? formatSeatMap(initialLayout),
      status: record?.status ?? 'active',
    },
  });

  useEffect(() => {
    setValue('seatMap', formatSeatMap(layout));
    if (layoutReady) setValue('capacity', countSeats(layout));
  }, [layout, layoutReady, setValue]);

  if (isEdit && !record) return <MissingRecord label="phòng chiếu" backTo="/admin/rooms" />;

  const handleContinue = () => {
    const size = normalizeDimensions(dimensions.rows, dimensions.columns);
    if (!size) {
      setDimensionErrors({
        rows: 'Nhập từ 1 đến 20 hàng.',
        columns: 'Nhập từ 1 đến 30 ghế.',
      });
      push('Kích thước sơ đồ không hợp lệ.', 'warning');
      return;
    }
    setDimensionErrors({});
    setLayout(createSeatLayout(size.rows, size.columns));
    setLayoutReady(true);
    push(`Đã tạo sơ đồ ${size.rows} × ${size.columns}, mặc định là ghế đơn.`, 'success');
  };

  const onSubmit = async (values) => {
    if (httpMode) {
      try {
        const selected = branches.find(
          (branch) => branch.name === (isEdit ? record.branch : values.branch),
        );
        if (!selected) throw new Error('Vui lòng chọn cụm rạp hợp lệ.');
        const input = { ...values, branchId: selected.id, seatMap: formatSeatMap(layout) };
        if (isEdit) await adminApi.rooms.update(id, input);
        else await adminApi.rooms.create(input);
        await reload();
        push('Đã lưu phòng chiếu.');
        navigate('/admin/rooms');
      } catch (error) {
        push(error.message, 'error');
      }
      return;
    }
    const selectedBranchId =
      branches.find((branch) => branch.name === values.branch)?.id ?? 'CN-001';
    const roomValues = {
      ...values,
      seatMap: formatSeatMap(layout),
      capacity: layoutReady ? countSeats(layout) : values.capacity,
    };

    saveRoomLayout(roomId, layout);
    persistRoom({
      id: roomId,
      branchId: selectedBranchId,
      ...roomValues,
      occupied: record?.occupied ?? 0,
    });
    push(isEdit ? `Đã cập nhật ${values.name}.` : `Đã thêm ${values.name}.`);
    navigate('/admin/rooms');
  };

  return (
    <FormTemplate
      title={isEdit ? 'Chỉnh sửa phòng chiếu' : 'Thêm phòng chiếu'}
      description={
        httpMode
          ? 'API chỉ lưu tên, cụm rạp khi tạo và kích thước phòng. Các trường khác là demo.'
          : 'Cấu hình phòng chiếu, sau đó chọn kích thước và vẽ sơ đồ ghế trên canvas.'
      }
      backTo="/admin/rooms"
      onSubmit={handleSubmit(onSubmit)}
      submitLabel={isEdit ? 'Lưu thay đổi' : 'Thêm phòng'}
      isSubmitting={isSubmitting}
      secondaryActions={<CancelLink to="/admin/rooms" />}
      sections={[
        {
          title: 'Thông tin phòng',
          children: (
            <>
              <FormField
                label="Tên phòng"
                htmlFor="room-name"
                required
                error={errors.name?.message}
              >
                <Input id="room-name" placeholder="VD: Phòng 4 VIP" {...register('name')} />
              </FormField>
              <FormField
                label="Cụm rạp"
                htmlFor="room-branch"
                required
                error={errors.branch?.message}
              >
                <Select id="room-branch" {...register('branch')} aria-disabled={httpMode && isEdit}>
                  {branchOptions.map((branch) => (
                    <option key={branch} value={branch}>
                      {branch}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField
                label="Định dạng"
                htmlFor="room-format"
                required
                error={errors.format?.message}
              >
                <Select id="room-format" {...register('format')}>
                  <option value="2D">2D</option>
                  <option value="3D">3D</option>
                  <option value="IMAX">IMAX</option>
                </Select>
              </FormField>
              <FormField
                label="Sức chứa"
                htmlFor="room-capacity"
                required
                hint="Tự cập nhật theo sơ đồ ghế sau khi tạo canvas."
                error={errors.capacity?.message}
              >
                <Input id="room-capacity" type="number" min={1} {...register('capacity')} />
              </FormField>
              <FormField
                label="Trạng thái"
                htmlFor="room-status"
                required
                error={errors.status?.message}
              >
                <Select id="room-status" {...register('status')}>
                  <option value="active">Đang hoạt động</option>
                  <option value="paused">Tạm ngưng</option>
                </Select>
              </FormField>
            </>
          ),
        },
      ]}
    >
      <Card className="p-4 md:p-6" data-testid="room-seat-layout">
        <div className="mb-4 border-b border-neutral-200 pb-4">
          <h2 className="text-xl font-semibold tracking-[-0.025em] text-neutral-900">Sơ đồ ghế</h2>
          <p className="mt-1 text-sm text-neutral-500">
            Nhập chiều dài và chiều rộng tính theo ghế đơn, bấm Tiếp tục để mở canvas chỉnh sửa.
          </p>
        </div>
        <SeatLayoutSizeForm
          idPrefix="room"
          values={dimensions}
          onChange={setDimensions}
          onContinue={handleContinue}
          errors={dimensionErrors}
        />
        <input type="hidden" {...register('seatMap')} />
        {errors.seatMap ? (
          <p role="alert" className="mt-2 text-xs text-error">
            {errors.seatMap.message}
          </p>
        ) : null}
        {httpMode ? (
          <p className="mt-4 text-sm">
            Chỉ lưu kích thước phòng; chỉnh sửa từng ghế chưa tích hợp.
          </p>
        ) : layoutReady ? (
          <div className="mt-6 border-t border-neutral-200 pt-6">
            <p className="mb-4 text-sm text-neutral-600">
              Click vào một cell để đổi loại ghế hoặc xoá ghế; nhấp đôi để biến ghế thành ô trống.
            </p>
            <SeatLayoutEditor
              layout={layout}
              onChange={setLayout}
              roomName={record?.name ?? 'phòng mới'}
              onNotice={push}
            />
          </div>
        ) : (
          <p className="mt-4 rounded-lg bg-neutral-50 p-4 text-sm text-neutral-500">
            Canvas sẽ xuất hiện sau khi bạn bấm “Tiếp tục”.
          </p>
        )}
      </Card>
    </FormTemplate>
  );
}

const localMinute = z.iso.datetime({ local: true, precision: -1 });
const showtimeSchema = z
  .object({
    movieId: z.string().min(1, 'Vui lòng chọn phim.'),
    branchId: z.string().min(1, 'Vui lòng chọn cụm rạp.'),
    roomId: z.string().min(1, 'Vui lòng chọn phòng chiếu.'),
    start: localMinute,
    end: z.union([localMinute, z.literal('')]),
    format: z.enum(['2D', '3D', 'IMAX']),
  })
  .refine(({ start, end }) => !end || end > start, {
    path: ['end'],
    message: 'Giờ kết thúc phải sau giờ bắt đầu.',
  });

export function ShowtimeFormPage() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const { push } = useToast();
  const { saveShowtime } = useAdminData();
  const { branchId, isBranchScoped } = useAuth();
  const record = showtimes.find((showtime) => showtime.id === id);
  const branchOptions = branches.filter((branch) => !isBranchScoped || branch.id === branchId);
  const initialBranch =
    record?.branchId ??
    branchOptions.find(({ id }) => id === search.get('cinemaId'))?.id ??
    branchOptions[0]?.id ??
    '';
  const initialRoom = rooms.find(
    (room) =>
      room.branchId === initialBranch &&
      (!record || room.id === record.roomId || room.name === record.room),
  );

  const {
    register,
    watch,
    setValue,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(showtimeSchema),
    defaultValues: {
      movieId: record?.movieId ?? movies[0]?.id ?? '',
      branchId: initialBranch,
      roomId: initialRoom?.id ?? '',
      start: record ? toCinemaDateTime(record.start) : '',
      end: record?.end ? toCinemaDateTime(record.end) : '',
      format: record?.format ?? '2D',
    },
  });
  const selectedBranchId = watch('branchId');
  const selectedRoomId = watch('roomId');
  const availableRooms = rooms.filter((room) => room.branchId === selectedBranchId);

  if (id && !record) return <MissingRecord label="suất chiếu" backTo="/admin/showtimes" />;
  if (httpMode && record && !canEditShowtime(record.status)) {
    return (
      <PageShell>
        <p className="mb-4 text-sm text-neutral-700">
          Chỉ sửa được suất chiếu ở trạng thái bản nháp hoặc đã lên lịch.
        </p>
        <CancelLink to={'/admin/showtimes/' + id} />
      </PageShell>
    );
  }

  async function submit(values) {
    const branch = branchOptions.find(({ id }) => id === values.branchId);
    const movie = movies.find(({ id }) => id === values.movieId);
    const room = availableRooms.find(({ id }) => id === values.roomId);
    if (!branch || !movie || !room) {
      setError('root', { message: 'Vui lòng chọn phim và phòng thuộc cụm rạp đang chọn.' });
      return;
    }
    const start = new Date(values.start + ':00+07:00');
    const end = values.end
      ? new Date(values.end + ':00+07:00')
      : new Date(start.getTime() + movie.duration * 60_000);
    const input = {
      branchId: branch.id,
      branch: branch.name,
      roomId: room.id,
      room: room.name,
      movieId: movie.id,
      movie: movie.title,
      format: values.format,
      start: start.toISOString(),
      end: end.toISOString(),
    };
    try {
      const saved = id
        ? await adminApi.showtimes.update(id, input)
        : await adminApi.showtimes.create({
            ...input,
            status: 'draft',
            sold: httpMode ? null : 0,
            capacity: httpMode ? null : room.capacity,
            price: null,
          });
      saveShowtime(saved);
      push(id ? 'Đã cập nhật suất chiếu.' : 'Đã tạo suất chiếu ở trạng thái bản nháp.');
      navigate('/admin/showtimes/' + saved.id);
    } catch (error) {
      setError('root', { message: showtimeSaveError(error) });
    }
  }

  return (
    <FormTemplate
      title={id ? 'Chỉnh sửa suất chiếu' : 'Tạo suất chiếu mới'}
      description="Chọn cụm rạp, phòng chiếu và giờ chiếu theo giờ Việt Nam."
      backTo="/admin/showtimes"
      onSubmit={handleSubmit(submit)}
      submitLabel={id ? 'Lưu thay đổi' : 'Tạo suất chiếu'}
      isSubmitting={isSubmitting}
      secondaryActions={<CancelLink to="/admin/showtimes" />}
      sections={[
        {
          title: 'Thông tin suất chiếu',
          children: (
            <>
              <FormField
                label="Phim"
                htmlFor="showtime-movie"
                required
                error={errors.movieId?.message}
              >
                <Select id="showtime-movie" {...register('movieId')}>
                  <option value="" disabled>
                    Chọn phim
                  </option>
                  {movies.map((movie) => (
                    <option key={movie.id} value={movie.id}>
                      {movie.title}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField
                label="Cụm rạp"
                htmlFor="showtime-branch"
                required
                error={errors.branchId?.message}
              >
                <Select
                  id="showtime-branch"
                  {...register('branchId', {
                    onChange: (event) =>
                      setValue(
                        'roomId',
                        rooms.find((room) => room.branchId === event.target.value)?.id ?? '',
                      ),
                  })}
                  disabled={Boolean(record && httpMode)}
                >
                  <option value="" disabled>
                    Chọn cụm rạp
                  </option>
                  {branchOptions.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField
                label="Phòng chiếu"
                htmlFor="showtime-room"
                required
                error={errors.roomId?.message}
              >
                <Select
                  id="showtime-room"
                  {...register('roomId')}
                  value={selectedRoomId}
                  disabled={availableRooms.length === 0}
                >
                  <option value="" disabled>
                    {availableRooms.length ? 'Chọn phòng' : 'Cụm rạp chưa có phòng chiếu'}
                  </option>
                  {availableRooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.name}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField
                label="Định dạng"
                htmlFor="showtime-format"
                required
                error={errors.format?.message}
              >
                <Select id="showtime-format" {...register('format')}>
                  {['2D', '3D', 'IMAX'].map((format) => (
                    <option key={format}>{format}</option>
                  ))}
                </Select>
              </FormField>
              <FormField
                label="Thời gian bắt đầu"
                htmlFor="showtime-start"
                required
                error={errors.start && 'Vui lòng nhập giờ bắt đầu hợp lệ.'}
              >
                <Input id="showtime-start" type="datetime-local" {...register('start')} />
              </FormField>
              <FormField
                label="Thời gian kết thúc"
                htmlFor="showtime-end"
                error={errors.end?.message}
              >
                <Input id="showtime-end" type="datetime-local" {...register('end')} />
                <p className="text-xs text-neutral-500">Để trống để tính theo thời lượng phim.</p>
              </FormField>
              {errors.root?.message && (
                <p className="text-sm text-red-700" role="alert">
                  {errors.root.message}
                </p>
              )}
            </>
          ),
        },
      ]}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Config-driven create/edit forms for smaller catalogues                     */
/* -------------------------------------------------------------------------- */

const statusOptions = [
  { value: 'active', label: 'Đang hoạt động' },
  { value: 'paused', label: 'Tạm ngưng' },
];

const simpleConfigs = {
  genres: {
    title: 'Thêm thể loại phim',
    editTitle: 'Chỉnh sửa thể loại phim',
    description: 'Tạo thể loại mới để phân loại phim trong hệ thống.',
    backTo: '/admin/genres',
    successLabel: 'thể loại',
    rows: genres,
    fields: [
      { name: 'name', label: 'Tên thể loại', required: true, placeholder: 'VD: Phiêu lưu' },
      {
        name: 'description',
        label: 'Mô tả',
        type: 'textarea',
        wide: true,
        placeholder: 'Mô tả ngắn về thể loại',
      },
      {
        name: 'status',
        label: 'Trạng thái',
        type: 'select',
        options: statusOptions,
        default: 'active',
      },
    ],
  },
  pricing: {
    title: 'Thêm bảng giá',
    editTitle: 'Chỉnh sửa bảng giá',
    description: 'Tạo bảng giá áp dụng cho loại ghế và định dạng phim.',
    backTo: '/admin/pricing',
    successLabel: 'bảng giá',
    rows: pricingRules,
    fields: [
      {
        name: 'name',
        label: 'Tên bảng giá',
        required: true,
        placeholder: 'VD: Bảng giá tiêu chuẩn',
      },
      {
        name: 'seatType',
        label: 'Loại ghế',
        type: 'select',
        options: ['Standard', 'VIP', 'Couple'],
        default: 'Standard',
      },
      {
        name: 'format',
        label: 'Định dạng',
        type: 'select',
        options: ['2D', '3D', 'IMAX'],
        default: '2D',
      },
      { name: 'price', label: 'Giá vé (₫)', type: 'number', required: true, default: 75000 },
      {
        name: 'status',
        label: 'Trạng thái',
        type: 'select',
        options: statusOptions,
        default: 'active',
      },
    ],
  },
  surcharges: {
    title: 'Thêm phụ thu',
    editTitle: 'Chỉnh sửa phụ thu',
    description: 'Cấu hình khoản phụ thu theo ngày, khung giờ hoặc loại ghế.',
    backTo: '/admin/surcharges',
    successLabel: 'phụ thu',
    rows: surcharges,
    fields: [
      { name: 'name', label: 'Tên phụ thu', required: true, placeholder: 'VD: Phụ thu cuối tuần' },
      {
        name: 'type',
        label: 'Áp dụng theo',
        type: 'select',
        options: ['Theo ngày', 'Theo khung giờ', 'Theo loại ghế'],
        default: 'Theo ngày',
      },
      { name: 'value', label: 'Giá trị', required: true, placeholder: 'VD: 20.000 ₫ / vé' },
      {
        name: 'branch',
        label: 'Cụm rạp áp dụng',
        type: 'select',
        options: ['Tất cả cụm rạp', ...branches.map((branch) => branch.name)],
        default: 'Tất cả cụm rạp',
      },
      {
        name: 'status',
        label: 'Trạng thái',
        type: 'select',
        options: statusOptions,
        default: 'active',
      },
    ],
  },
  concessions: {
    title: 'Thêm sản phẩm',
    editTitle: 'Chỉnh sửa sản phẩm',
    description: 'Thêm sản phẩm bắp nước vào danh mục hàng bán kèm.',
    backTo: '/admin/concessions',
    successLabel: 'sản phẩm',
    rows: concessions,
    fields: [
      { name: 'name', label: 'Tên sản phẩm', required: true, placeholder: 'VD: Bắp rang bơ lớn' },
      {
        name: 'category',
        label: 'Danh mục',
        type: 'select',
        options: ['Bắp rang', 'Nước uống', 'Đồ ăn nhẹ', 'Đồ ngọt'],
        default: 'Bắp rang',
      },
      { name: 'price', label: 'Giá bán (₫)', type: 'number', required: true, default: 45000 },
      { name: 'stock', label: 'Tồn kho', type: 'number', default: 0 },
      {
        name: 'status',
        label: 'Trạng thái',
        type: 'select',
        options: statusOptions,
        default: 'active',
      },
    ],
  },
  combos: {
    title: 'Thêm combo',
    editTitle: 'Chỉnh sửa combo',
    description: 'Tạo gói combo bắp nước đi kèm vé xem phim.',
    backTo: '/admin/concessions/combos',
    successLabel: 'combo',
    rows: combos,
    fields: [
      { name: 'name', label: 'Tên combo', required: true, placeholder: 'VD: Combo Couple' },
      {
        name: 'items',
        label: 'Bao gồm',
        required: true,
        placeholder: 'VD: 2 bắp + 2 nước',
        wide: true,
      },
      { name: 'price', label: 'Giá bán (₫)', type: 'number', required: true, default: 120000 },
      {
        name: 'status',
        label: 'Trạng thái',
        type: 'select',
        options: statusOptions,
        default: 'active',
      },
    ],
  },
  customers: {
    title: 'Thêm khách hàng',
    editTitle: 'Chỉnh sửa khách hàng',
    description: 'Tạo hồ sơ khách hàng mới để quản lý lịch sử đặt vé.',
    backTo: '/admin/customers',
    successLabel: 'khách hàng',
    rows: customers,
    fields: [
      { name: 'name', label: 'Họ tên', required: true, placeholder: 'VD: Nguyễn Văn A' },
      { name: 'phone', label: 'Điện thoại', required: true, placeholder: '0901 234 567' },
      {
        name: 'email',
        label: 'Email',
        type: 'email',
        required: true,
        placeholder: 'khachhang@example.com',
        wide: true,
      },
      {
        name: 'status',
        label: 'Trạng thái',
        type: 'select',
        options: statusOptions,
        default: 'active',
      },
    ],
  },
  employees: {
    title: 'Thêm nhân viên',
    editTitle: 'Chỉnh sửa nhân viên',
    description: 'Tạo tài khoản nhân viên và phân công cụm rạp.',
    backTo: '/admin/employees',
    successLabel: 'nhân viên',
    rows: employees,
    fields: [
      { name: 'name', label: 'Họ tên', required: true, placeholder: 'VD: Vũ Đức Toàn' },
      {
        name: 'role',
        label: 'Vai trò',
        type: 'select',
        options: ['Quản lý', 'Nhân viên soát vé', 'Nhân viên bán vé'],
        default: 'Nhân viên soát vé',
      },
      {
        name: 'branch',
        label: 'Cụm rạp',
        type: 'select',
        options: branches.map((branch) => branch.name),
        default: branches[0]?.name ?? '',
        wide: true,
      },
      { name: 'shift', label: 'Ca làm việc', required: true, placeholder: '08:00 – 16:00' },
      { name: 'phone', label: 'Điện thoại', required: true, placeholder: '0905 111 222' },
      {
        name: 'status',
        label: 'Trạng thái',
        type: 'select',
        options: statusOptions,
        default: 'active',
      },
    ],
  },
};

function buildSimpleSchema(fields) {
  const shape = {};

  fields.forEach((field) => {
    let schema =
      field.type === 'number'
        ? z.coerce.number({ error: `${field.label} phải là số.` })
        : z.string().trim();

    if (field.type === 'email') {
      schema = z.email('Email không hợp lệ.');
    } else if (field.required) {
      schema =
        field.type === 'number'
          ? schema.min(0, `${field.label} không được âm.`)
          : schema.min(1, `Vui lòng nhập ${field.label.toLowerCase()}.`);
    }

    shape[field.name] = schema;
  });

  return z.object(shape);
}

function SimpleFormPage({ configKey }) {
  const { id } = useParams();
  const base = simpleConfigs[configKey];
  const config =
    httpMode && configKey === 'genres'
      ? { ...base, fields: base.fields.filter((f) => f.name === 'name') }
      : httpMode && configKey === 'pricing'
        ? { ...base, fields: base.fields.filter((f) => f.name === 'price') }
        : base;
  const navigate = useNavigate();
  const { push } = useToast();
  const { reload } = useAdminData();
  const isEdit = Boolean(id);
  const record = config.rows.find((item) => item.id === id);
  const schema = buildSimpleSchema(config.fields);

  const defaultValues = Object.fromEntries(
    config.fields.map((field) => [
      field.name,
      record?.[field.name] ?? field.default ?? (field.type === 'number' ? 0 : ''),
    ]),
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues });

  if (isEdit && !record) {
    return <MissingRecord label={config.successLabel} backTo={config.backTo} />;
  }

  const onSubmit = async (values) => {
    if (httpMode && ['genres', 'pricing'].includes(configKey)) {
      try {
        const resource = configKey === 'genres' ? adminApi.genres : adminApi.pricingRules;
        if (configKey === 'pricing' && !isEdit)
          throw new Error('Chỉ hỗ trợ cập nhật bảng giá có sẵn.');
        if (isEdit) await resource.update(id, values);
        else await resource.create(values);
        await reload();
      } catch (error) {
        push(error.message, 'error');
        return;
      }
    }
    const name = values.name ?? config.successLabel;
    push(
      isEdit
        ? `Đã cập nhật ${config.successLabel} “${name}”.`
        : `Đã thêm ${config.successLabel} “${name}” thành công.`,
    );
    navigate(config.backTo);
  };

  return (
    <FormTemplate
      title={isEdit ? config.editTitle : config.title}
      description={config.description}
      backTo={config.backTo}
      onSubmit={handleSubmit(onSubmit)}
      submitLabel={isEdit ? 'Lưu thay đổi' : 'Thêm mới'}
      isSubmitting={isSubmitting}
      secondaryActions={<CancelLink to={config.backTo} />}
      sections={[
        {
          title: 'Thông tin chung',
          children: config.fields.map((field) => (
            <FormField
              key={field.name}
              label={field.label}
              htmlFor={`simple-${field.name}`}
              required={field.required}
              className={field.wide ? 'sm:col-span-2' : undefined}
              error={errors[field.name]?.message}
            >
              {field.type === 'select' ? (
                <Select id={`simple-${field.name}`} {...register(field.name)}>
                  {field.options.map((option) => {
                    const normalized =
                      typeof option === 'string' ? { value: option, label: option } : option;
                    return (
                      <option key={normalized.value} value={normalized.value}>
                        {normalized.label}
                      </option>
                    );
                  })}
                </Select>
              ) : field.type === 'textarea' ? (
                <Textarea
                  id={`simple-${field.name}`}
                  placeholder={field.placeholder}
                  {...register(field.name)}
                />
              ) : (
                <Input
                  id={`simple-${field.name}`}
                  type={field.type ?? 'text'}
                  step={field.type === 'number' ? 1000 : undefined}
                  placeholder={field.placeholder}
                  {...register(field.name)}
                />
              )}
            </FormField>
          )),
        },
      ]}
    />
  );
}

export const GenreFormPage = () => <SimpleFormPage configKey="genres" />;
export const PricingFormPage = () => <SimpleFormPage configKey="pricing" />;
export const SurchargeFormPage = () => <SimpleFormPage configKey="surcharges" />;
export const ConcessionFormPage = () => <SimpleFormPage configKey="concessions" />;
export const ComboFormPage = () => <SimpleFormPage configKey="combos" />;
export const CustomerFormPage = () => <SimpleFormPage configKey="customers" />;
export const EmployeeFormPage = () => <SimpleFormPage configKey="employees" />;

export { combos, concessions, customers, employees, genres, pricingRules, surcharges };
