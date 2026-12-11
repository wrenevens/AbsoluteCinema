import { Link, useParams } from 'react-router-dom';
import { branches, movies, rooms } from '@/admin/api/dataset';
import { useAdminData } from '@/admin/api/provider';
import { PermissionGate } from '@/admin/app/auth-context';
import { PERMISSIONS } from '@/admin/app/permissions';
import { Card } from '@/admin/components/ui/card';
import { Button } from '@/admin/components/ui/button';
import { MoviePoster } from '@/components/MoviePoster';
import { mediaUrl } from '@/services/apiClient';
import { formatDate } from '@/admin/lib/format';
import { DetailTemplate } from '@/admin/templates';
import { CatalogFormDialog } from './form-pages';

const details = {
  movies: {
    rows: movies,
    backTo: '/admin/movies',
    edit: PERMISSIONS.MOVIE_UPDATE,
    title: (row) => row.title,
    profile: (movie) => [
      ['Thời lượng', `${movie.duration} phút`],
      ['Đạo diễn', movie.director],
      ['Diễn viên', movie.cast],
      ['Thể loại', movie.genres.join(', ')],
      ['Khởi chiếu', formatDate(movie.releaseDate)],
      ['Ngôn ngữ', movie.language],
      ['Phân loại', movie.rating],
    ],
    children: (movie) => (
      <Card className="flex flex-row gap-4 p-4">
        <div className="w-32 shrink-0 overflow-hidden rounded">
          <MoviePoster url={movie.image} alt={`Poster phim ${movie.title}`} lazy />
        </div>
        <div className="grid content-start gap-3">
          {movie.description && <p className="whitespace-pre-wrap">{movie.description}</p>}
          {mediaUrl(movie.trailer) && (
            <a className="text-primary-700 underline" href={mediaUrl(movie.trailer)}>
              Xem trailer
            </a>
          )}
        </div>
      </Card>
    ),
  },
  branches: {
    rows: branches,
    backTo: '/admin/branches',
    edit: PERMISSIONS.BRANCH_UPDATE,
    title: (row) => row.name,
    profile: (row) => [
      ['Địa chỉ', row.address],
      ['Tỉnh/thành', row.city],
      ['Điện thoại', row.phone],
      ['Ngày tạo', formatDate(row.createdAt)],
    ],
    children: (row) => (
      <Card className="grid gap-2 p-4">
        <h2 className="font-semibold">Phòng chiếu</h2>
        {row.rooms === 0 && <p>Chưa có phòng chiếu.</p>}
        {rooms
          .filter((room) => room.branchId === row.id)
          .map((room) => (
            <Link
              key={room.id}
              className="text-primary-700 underline"
              to={`/admin/rooms/${room.id}`}
            >
              {room.name}
            </Link>
          ))}
      </Card>
    ),
  },
  rooms: {
    rows: rooms,
    backTo: '/admin/rooms',
    edit: PERMISSIONS.ROOM_UPDATE,
    title: (row) => row.name,
    profile: (row) => [
      ['Cụm rạp', row.branch],
      ['Kích thước (hàng × cột)', row.seatMap],
    ],
    children: (row) => (
      <Button asChild>
        <Link to={`/admin/seat-map?room=${row.id}`}>Xem sơ đồ ghế</Link>
      </Button>
    ),
  },
};

export function CatalogDetail({ domain }) {
  useAdminData();
  const { id } = useParams();
  const config = details[domain];
  const row = config.rows.find((item) => item.id === id);

  if (!row) return <DetailTemplate title="Không tìm thấy bản ghi" backTo={config.backTo} />;

  return (
    <DetailTemplate
      title={config.title(row)}
      backTo={config.backTo}
      profile={config.profile(row).map(([label, value]) => ({ label, value: value || '—' }))}
      actions={
        <PermissionGate permission={config.edit}>
          {domain === 'rooms' ? (
            <Button asChild>
              <Link to={`${config.backTo}/${id}/edit`}>Chỉnh sửa</Link>
            </Button>
          ) : (
            <CatalogFormDialog domain={domain} record={row} trigger={<Button>Chỉnh sửa</Button>} />
          )}
        </PermissionGate>
      }
    >
      {config.children?.(row)}
    </DetailTemplate>
  );
}
