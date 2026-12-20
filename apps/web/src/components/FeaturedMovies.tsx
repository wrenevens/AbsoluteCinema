import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { moviePath } from '../features/movies/queries';
import type { Movie } from '../types';
import { FeaturedMoviesBackdrop } from './FeaturedMoviesBackdrop';
import { MovieCard } from './MovieCard';

type Direction = -1 | 1;

type Slide = {
  direction: Direction;
  previousBounds: Map<HTMLElement, DOMRect>;
};

const reducedMotion = '(prefers-reduced-motion: reduce)';
const slideTiming: KeyframeAnimationOptions = {
  duration: 400,
  easing: 'cubic-bezier(0.22, 0.36, 0.3, 1)',
  fill: 'both',
};

function cardPositions(viewport: HTMLDivElement) {
  const positions = new Map<HTMLElement, DOMRect>();
  for (const card of viewport.querySelectorAll<HTMLElement>('.featured-movies__card')) {
    const poster = card.querySelector('.catalog-card__poster');
    if (poster) positions.set(card, poster.getBoundingClientRect());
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
  const selectedIndex = Math.max(
    0,
    movies.findIndex(({ id }) => id === activeId),
  );
  const centerMovie = movies[selectedIndex];

  useLayoutEffect(() => {
    const stage = viewport.current;
    if (!stage || !slide) return;

    const preference = window.matchMedia(reducedMotion);
    const finish = () => setSlide((current) => (current === slide ? null : current));
    if (preference.matches) {
      finish();
      return;
    }

    const stageBounds = stage.getBoundingClientRect();
    const isOutside = (bounds: DOMRect) =>
      bounds.right <= stageBounds.left || bounds.left >= stageBounds.right;
    const animations: Animation[] = [];
    for (const [card, after] of cardPositions(stage)) {
      const before = slide.previousBounds.get(card);
      if (!before?.width || !after.width || (isOutside(before) && isOutside(after))) continue;
      const x = before.left - after.left;
      const y = before.top - after.top;
      // Keep a poster wrapping around the end behind the neighboring posters.
      const zIndex = x * slide.direction < 0 ? '0' : '1';
      animations.push(
        card.animate(
          [
            {
              transform: `translate(${x}px, ${y}px) scale(${before.width / after.width}, ${before.height / after.height})`,
              zIndex,
            },
            { transform: 'none', zIndex },
          ],
          slideTiming,
        ),
      );
    }

    void Promise.allSettled(animations.map((animation) => animation.finished)).then(finish);
    preference.addEventListener('change', finish);
    return () => {
      preference.removeEventListener('change', finish);
      animations.forEach((animation) => animation.cancel());
    };
  }, [slide]);

  function move(direction: Direction) {
    if (slide || movies.length < 2) return false;
    const stage = viewport.current;
    if (stage?.contains(document.activeElement)) stage.focus({ preventScroll: true });
    if (stage && typeof stage.animate === 'function' && !window.matchMedia(reducedMotion).matches) {
      setSlide({ direction, previousBounds: cardPositions(stage) });
    }
    setActiveId(movies[(selectedIndex + direction + movies.length) % movies.length].id);
    return true;
  }

  const advance = useEffectEvent(() => move(1));
  const activeMovieId = centerMovie?.id;
  useEffect(() => {
    if (movies.length < 2) return;
    let remaining = 5_000;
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
      if (document.hidden || advance()) return;
      // An animation may still be settling after the tab becomes visible.
      remaining = 50;
      syncVisibility();
    }

    document.addEventListener('visibilitychange', syncVisibility);
    syncVisibility();
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, [activeMovieId, movies.length]);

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
      <h1 id="featured-title">Phim gợi ý</h1>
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
            aria-disabled={slide ? true : undefined}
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
