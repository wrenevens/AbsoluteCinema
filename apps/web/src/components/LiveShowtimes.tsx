import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiClient, type ApiResponse } from '../services/apiClient';
import type { Showtime } from '../features/booking/live';
import { CatalogStatus } from './CatalogStatus';

export function LiveShowtimes({ movieId }: { movieId: string }) {
  const query = useQuery({
    queryKey: ['live-showtimes', movieId],
    queryFn: ({ signal }) =>
      apiClient<ApiResponse<Showtime[]>>(
        `/showtimes?movieId=${encodeURIComponent(movieId)}&limit=100`,
        { signal },
      ),
  });
  if (query.isPending) return <CatalogStatus message="Đang tải suất chiếu…" />;
  if (query.isError)
    return (
      <CatalogStatus message="Không tải được suất chiếu." retry={() => void query.refetch()} />
    );
  return (
    <div className="live-showtimes">
      {query.data.data.length ? (
        query.data.data.map((show) => (
          <Link className="cinema-control" key={show.id} to={`/checkout/${show.id}`}>
            {new Date(show.startsAt).toLocaleString('vi-VN', {
              timeZone: 'Asia/Ho_Chi_Minh',
              dateStyle: 'medium',
              timeStyle: 'short',
            })}{' '}
            · {show.format}
          </Link>
        ))
      ) : (
        <p>Chưa có suất chiếu đang mở bán.</p>
      )}
    </div>
  );
}
