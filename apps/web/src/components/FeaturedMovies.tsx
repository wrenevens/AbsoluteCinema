import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { moviePath } from '../features/movies/queries';
import type { Movie } from '../types';
import { MovieCard } from './MovieCard';

export function FeaturedMovies({
  movies,
  genreNames,
}: {
  movies: Movie[];
  genreNames: ReadonlyMap<string, string>;
}) {
  const [activeId, setActiveId] = useState<string>();
  const touchStart = useRef<number | undefined>(undefined);
  const activeIndex = Math.max(
    0,
    movies.findIndex((movie) => movie.id === activeId),
  );

  function movieAt(offset: number) {
    return movies[(activeIndex + offset + movies.length) % movies.length];
  }

  function move(offset: number) {
    setActiveId(movieAt(offset).id);
  }

  return (
    <section className="featured-movies" aria-labelledby="featured-title">
      <h1 className="cinema-title" id="featured-title">
        Phim nổi bật
      </h1>
      <div
        className="featured-movies__viewport"
        onKeyDown={(event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          move(event.key === 'ArrowLeft' ? -1 : 1);
        }}
        onTouchStart={(event) => {
          touchStart.current = event.touches[0]?.clientX;
        }}
        onTouchEnd={(event) => {
          const start = touchStart.current;
          const end = event.changedTouches[0]?.clientX;
          touchStart.current = undefined;
          if (start !== undefined && end !== undefined && Math.abs(end - start) > 45) {
            move(end > start ? -1 : 1);
          }
        }}
        onTouchCancel={() => {
          touchStart.current = undefined;
        }}
      >
        {movies.map((_, index) => {
          const offset = index - Math.floor(movies.length / 2);
          const movie = movieAt(offset);
          return (
            <MovieCard
              key={movie.id}
              movie={movie}
              genreNames={genreNames}
              lazy={false}
              className={`featured-movies__card featured-movies__card--${offset + 3}`}
            />
          );
        })}
      </div>
      <div className="featured-movies__actions">
        {movies.length > 1 && (
          <button
            className="cinema-control carousel-arrow"
            type="button"
            aria-label="Phim trước"
            onClick={() => move(-1)}
          >
            ‹
          </button>
        )}
        <Link
          className="cinema-control cinema-control--primary featured-movies__detail"
          to={moviePath(movieAt(0).id)}
        >
          Xem chi tiết
        </Link>
        {movies.length > 1 && (
          <button
            className="cinema-control carousel-arrow"
            type="button"
            aria-label="Phim tiếp theo"
            onClick={() => move(1)}
          >
            ›
          </button>
        )}
      </div>
    </section>
  );
}
