import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { moviePath } from '../features/movies/queries';
import { mediaUrl } from '../services/apiClient';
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
  const viewport = useRef<HTMLDivElement>(null);
  const selectedIndex = Math.max(
    0,
    movies.findIndex(({ id }) => id === activeId),
  );
  const centerMovie = movies[selectedIndex];
  if (!centerMovie) return null;
  const backdrop = mediaUrl(centerMovie.posterUrl);

  function move(direction: -1 | 1) {
    if (movies.length < 2) return;
    const stage = viewport.current;
    if (stage?.contains(document.activeElement)) stage.focus({ preventScroll: true });
    setActiveId(movies[(selectedIndex + direction + movies.length) % movies.length].id);
  }

  return (
    <section
      className="featured-movies"
      aria-labelledby="featured-title"
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        move(event.key === 'ArrowLeft' ? -1 : 1);
      }}
    >
      {backdrop && (
        <div
          className="featured-movies__backdrop"
          style={{ backgroundImage: `url(${JSON.stringify(backdrop)})` }}
          aria-hidden="true"
        />
      )}
      <h1 id="featured-title">Phim nổi bật</h1>
      <div
        className="featured-movies__viewport"
        ref={viewport}
        tabIndex={-1}
        onTouchStart={(event) => {
          touchStart.current = event.touches[0]?.clientX;
        }}
        onTouchEnd={(event) => {
          const start = touchStart.current;
          const end = event.changedTouches[0]?.clientX;
          touchStart.current = undefined;
          if (start !== undefined && end !== undefined && Math.abs(end - start) > 44) {
            move(end > start ? -1 : 1);
          }
        }}
        onTouchCancel={() => {
          touchStart.current = undefined;
        }}
      >
        {movies.map((_, index) => {
          const offset = index - Math.floor(movies.length / 2);
          const movie = movies[(selectedIndex + offset + movies.length) % movies.length];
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
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
        )}
        <Link className="cinema-control cinema-control--primary" to={moviePath(centerMovie.id)}>
          Xem chi tiết
        </Link>
        {movies.length > 1 && (
          <button
            className="cinema-control carousel-arrow"
            type="button"
            aria-label="Phim tiếp theo"
            onClick={() => move(1)}
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        )}
      </div>
      <p className="cinema-sr-only" aria-live="polite">
        {centerMovie.title}
      </p>
    </section>
  );
}
