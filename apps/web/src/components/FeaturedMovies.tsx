import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { moviePath } from '../features/movies/queries';
import type { Movie } from '../types';
import { FeaturedMoviesBackdrop } from './FeaturedMoviesBackdrop';
import { MovieCard } from './MovieCard';

type Direction = -1 | 1;
type CardPositions = Map<string, { card: HTMLElement; bounds: DOMRect }>;

interface Slide {
  toId: string;
  direction: Direction;
  before: CardPositions;
}

const reducedMotion = '(prefers-reduced-motion: reduce)';
const slideTiming: KeyframeAnimationOptions = {
  duration: 400,
  easing: 'cubic-bezier(0.22, 0.36, 0.3, 1)',
  fill: 'both',
};

function cardPositions(viewport: HTMLDivElement): CardPositions {
  const positions: CardPositions = new Map();
  for (const card of viewport.querySelectorAll<HTMLElement>('.featured-movies__card')) {
    const poster = card.querySelector('.catalog-card__poster');
    const id = card.dataset.movieId;
    if (id && poster) positions.set(id, { card, bounds: poster.getBoundingClientRect() });
  }
  return positions;
}

export function FeaturedMovies({
  movies,
  genreNames,
}: {
  movies: Movie[];
  genreNames: ReadonlyMap<string, string>;
}) {
  const [activeId, setActiveId] = useState<string>();
  const [slide, setSlide] = useState<Slide | null>(null);
  const touchStart = useRef<number | undefined>(undefined);
  const viewport = useRef<HTMLDivElement>(null);
  const selectedId = slide?.toId ?? activeId;
  const selectedIndex = Math.max(
    0,
    movies.findIndex(({ id }) => id === selectedId),
  );
  const centerMovie = movies[selectedIndex];
  const advance = useRef<() => boolean>(() => false);

  useLayoutEffect(() => {
    if (!slide || !viewport.current) return;

    const preference = window.matchMedia(reducedMotion);
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      setActiveId(slide.toId);
      setSlide(null);
    };
    if (preference.matches) {
      finish();
      return;
    }

    const stage = viewport.current;
    const stageBounds = stage.getBoundingClientRect();
    const isOutside = (bounds: DOMRect) =>
      bounds.right <= stageBounds.left || bounds.left >= stageBounds.right;
    const animations: Animation[] = [];
    for (const [id, { card, bounds: after }] of cardPositions(stage)) {
      const before = slide.before.get(id)?.bounds;
      if (!before?.width || !after.width || (isOutside(before) && isOutside(after))) continue;
      const x = before.left - after.left;
      const y = before.top - after.top;
      const wrapping = x * slide.direction < 0;
      const zIndex = wrapping ? '0' : '1';
      // A card re-enters on the other side behind the neighboring posters.
      animations.push(
        card.animate(
          [
            {
              transform: `translate(${x}px, ${y}px) scale(${before.width / after.width}, ${before.height / after.height})`,
              zIndex,
            },
            { transform: 'translate(0px, 0px) scale(1)', zIndex },
          ],
          slideTiming,
        ),
      );
    }
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(finish);
    preference.addEventListener('change', finish);
    return () => {
      settled = true;
      preference.removeEventListener('change', finish);
      animations.forEach((animation) => animation.cancel());
    };
  }, [slide]);

  function move(direction: Direction) {
    if (slide || movies.length < 2) return false;
    const toId = movies[(selectedIndex + direction + movies.length) % movies.length].id;
    const stage = viewport.current;
    if (!stage || window.matchMedia(reducedMotion).matches || typeof stage.animate !== 'function') {
      setActiveId(toId);
      return true;
    }
    if (stage.contains(document.activeElement)) stage.focus({ preventScroll: true });
    setSlide({ toId, direction, before: cardPositions(stage) });
    return true;
  }

  useLayoutEffect(() => {
    advance.current = () => move(1);
  });

  useEffect(() => {
    if (movies.length < 2) return;
    let remaining = 10_000;
    let startedAt = 0;
    let timer: number | undefined;

    function syncVisibility() {
      if (document.hidden) {
        if (timer === undefined) return;
        window.clearTimeout(timer);
        timer = undefined;
        remaining = Math.max(0, remaining - (performance.now() - startedAt));
      } else if (timer === undefined) {
        startedAt = performance.now();
        timer = window.setTimeout(onTimeout, remaining);
      }
    }

    function onTimeout() {
      timer = undefined;
      remaining = 0;
      if (document.hidden || advance.current()) return;
      // A suspended animation can still be settling when the budget elapses.
      remaining = 50;
      syncVisibility();
    }

    document.addEventListener('visibilitychange', syncVisibility);
    syncVisibility();
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, [centerMovie?.id, movies.length]);

  if (!centerMovie) return null;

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
      <FeaturedMoviesBackdrop movies={movies} centerId={centerMovie.id} />
      <h1 className="cinema-title" id="featured-title">
        Phim nổi bật
      </h1>
      <div
        className="featured-movies__viewport"
        ref={viewport}
        tabIndex={-1}
        data-sliding={slide ? true : undefined}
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
          const movie = movies[(selectedIndex + offset + movies.length) % movies.length];
          return (
            <MovieCard
              key={movie.id}
              movie={movie}
              genreNames={genreNames}
              lazy={false}
              inactive={Boolean(slide)}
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
            aria-disabled={slide ? true : undefined}
            onClick={() => move(-1)}
          >
            ‹
          </button>
        )}
        <Link
          className="cinema-control cinema-control--primary featured-movies__detail"
          to={moviePath(centerMovie.id)}
        >
          Xem chi tiết
        </Link>
        {movies.length > 1 && (
          <button
            className="cinema-control carousel-arrow"
            type="button"
            aria-label="Phim tiếp theo"
            aria-disabled={slide ? true : undefined}
            onClick={() => move(1)}
          >
            ›
          </button>
        )}
      </div>
      <p className="cinema-sr-only">{centerMovie.title}</p>
      {centerMovie.description && (
        <p className="featured-movies__description">{centerMovie.description}</p>
      )}
    </section>
  );
}
