import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { CatalogStatus } from '../components/CatalogStatus';
import { MoviePoster } from '../components/MoviePoster';
import { movieShowtimesPath } from '../features/booking/preview';
import { movieDetail, movieGenres, uuidPattern } from '../features/movies/queries';
import { youtubeVideoId } from '../features/movies/youtube';
import { formatDate } from '../lib/format';
import { ApiError, isResourceNotFound, mediaUrl } from '../services/apiClient';
import '../styles/movie-trailer.css';
import { ErrorPage } from './ErrorPage';

export function MovieDetailPage() {
  const { movieId = '' } = useParams();
  const validId = uuidPattern.test(movieId);
  const movie = useQuery(movieDetail(movieId));
  const genres = useQuery({ ...movieGenres, enabled: Boolean(movie.data?.genreIds.length) });

  if (
    !validId ||
    isResourceNotFound(movie.error) ||
    (movie.error instanceof ApiError && movie.error.status === 400)
  ) {
    return (
      <ErrorPage
        status={404}
        title="Không tìm thấy phim"
        description="Phim này có thể đã được gỡ khỏi danh mục hoặc đường dẫn không chính xác."
      />
    );
  }

  if (movie.isPending || movie.isError) {
    return (
      <div className="catalog-page">
        {movie.isPending ? (
          <CatalogStatus message="Đang tải thông tin phim…" />
        ) : (
          <CatalogStatus
            message="Không tải được thông tin phim."
            retry={() => void movie.refetch()}
          />
        )}
      </div>
    );
  }

  const data = movie.data;
  const genreNames = new Map(genres.data?.map(({ id, name }) => [id, name]));
  const genreLabel = data.genreIds.flatMap((id) => genreNames.get(id) ?? []).join(', ');
  const trailerId = youtubeVideoId(data.trailerUrl);
  const trailerLink = trailerId ? null : mediaUrl(data.trailerUrl);
  const credits = [
    ['Đạo diễn', data.director],
    ['Diễn viên', data.actors],
    ['Ngôn ngữ', data.language],
    ['Khởi chiếu', data.releaseDate ? formatDate(data.releaseDate) : null],
  ].filter(([, value]) => value);

  return (
    <div>
      {trailerId && (
        <section className="movie-trailer-player" aria-label={`Trailer ${data.title}`}>
          <iframe
            key={trailerId}
            title={`Trailer ${data.title}`}
            src={`https://www.youtube-nocookie.com/embed/${trailerId}?autoplay=1&playsinline=1`}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
          <a
            href={`https://www.youtube.com/watch?v=${trailerId}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Mở trên YouTube ↗
          </a>
        </section>
      )}
      <div className="catalog-page movie-detail-page">
        <article className="movie-detail" aria-labelledby="movie-title">
          <div className="movie-detail__poster">
            <MoviePoster url={data.posterUrl} alt={`Poster phim ${data.title}`} />
          </div>
          <div className="movie-detail__info">
            <h1 id="movie-title">{data.title}</h1>
            {credits.length > 0 && (
              <dl className="movie-detail__credits">
                {credits.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <dl className="movie-detail__facts">
              <div>
                <dt>Thể loại</dt>
                <dd>{genres.isLoading ? 'Đang tải…' : genreLabel || 'Chưa có thông tin'}</dd>
              </div>
              <div>
                <dt>Thời lượng</dt>
                <dd>{data.durationMinutes} phút</dd>
              </div>
              <div>
                <dt>Lứa tuổi</dt>
                <dd>{data.ageRating ?? 'Chưa phân loại'}</dd>
              </div>
              <div>
                <dt>Điểm đánh giá</dt>
                <dd>{data.score != null ? `${data.score.toFixed(1)}/10` : 'Chưa có điểm'}</dd>
              </div>
            </dl>
            {genres.isError && (
              <CatalogStatus
                message="Không tải được thể loại."
                retry={() => void genres.refetch()}
              />
            )}
            <section
              className="movie-detail__description"
              aria-labelledby="movie-description-title"
            >
              <h2 id="movie-description-title">Chi tiết</h2>
              <p>{data.description || 'Chưa có nội dung giới thiệu.'}</p>
            </section>
            <div className="movie-detail__actions">
              <Link
                className="cinema-control cinema-control--primary"
                to={movieShowtimesPath(data.id)}
              >
                Mua vé
              </Link>
              {trailerLink && (
                <a
                  className="cinema-control"
                  href={trailerLink}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Mở video gốc
                </a>
              )}
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
