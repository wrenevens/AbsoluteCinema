import type { ReactNode } from 'react';
import { movieGenreLabel, type Movie } from '../../data/movies';

export function MovieDetails({ movie, children }: { movie: Movie; children: ReactNode }) {
  return (
    <div className="movie-detail__info">
      <div className="movie-detail__heading">
        <h1 id="movie-detail-title">{movie.title}</h1>
        <p className="movie-detail__rating">
          <span aria-hidden="true">★</span> Đánh giá {movie.rating}/10
        </p>
      </div>

      <dl className="movie-detail__credits">
        <div>
          <dt>Đạo diễn</dt>
          <dd>{movie.director}</dd>
        </div>
        <div>
          <dt>Biên kịch</dt>
          <dd>{movie.screenplay}</dd>
        </div>
      </dl>

      <dl className="movie-detail__facts">
        <div>
          <dt>Thể loại</dt>
          <dd>{movieGenreLabel(movie)}</dd>
        </div>
        <div>
          <dt>Thời lượng</dt>
          <dd>{movie.durationMinutes} phút</dd>
        </div>
        <div>
          <dt>Lứa tuổi</dt>
          <dd>{movie.age}</dd>
        </div>
      </dl>

      <section className="movie-detail__synopsis" aria-labelledby="movie-synopsis-title">
        <h2 id="movie-synopsis-title">Chi tiết</h2>
        <p>{movie.synopsis}</p>
      </section>

      {children}
    </div>
  );
}
