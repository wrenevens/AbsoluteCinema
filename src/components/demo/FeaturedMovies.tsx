import { useRef, useState } from 'react';
import { MovieCard } from './MovieCard';
import { MovieTicket } from '../movie/MovieTicket';
import { defaultMovie, featuredMovies } from '../../data/movies';

export function FeaturedMovies() {
  const [selected, setSelected] = useState(defaultMovie);
  const touchStart = useRef<number | null>(null);
  const activeIndex = featuredMovies.indexOf(selected);

  function movieAtOffset(offset: number) {
    return featuredMovies[(activeIndex + offset + featuredMovies.length) % featuredMovies.length];
  }

  return (
    <section id="phim-noi-bat" className="featured" aria-labelledby="featured-title">
      <h1 id="featured-title" className="demo-section-title">
        Phim nổi bật
      </h1>
      <div
        className="featured__viewport"
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            setSelected(movieAtOffset(event.key === 'ArrowLeft' ? -1 : 1));
          }
        }}
        onTouchStart={(event) => {
          touchStart.current = event.touches[0].clientX;
        }}
        onTouchEnd={(event) => {
          if (touchStart.current === null) return;
          const distance = event.changedTouches[0].clientX - touchStart.current;
          touchStart.current = null;
          if (Math.abs(distance) > 45) setSelected(movieAtOffset(distance > 0 ? -1 : 1));
        }}
        onTouchCancel={() => {
          touchStart.current = null;
        }}
      >
        <div className="featured__movies">
          {[-2, -1, 0, 1, 2].map((offset, index) => {
            const movie = movieAtOffset(offset);
            return (
              <MovieCard
                key={movie.id}
                className={`featured__movie featured__movie--${index + 1}`}
                movie={movie}
              />
            );
          })}
        </div>
      </div>
      <div className="featured__actions">
        <button
          className="featured__arrow"
          type="button"
          aria-label="Phim trước"
          onClick={() => setSelected(movieAtOffset(-1))}
        >
          <img
            className="rotate-90"
            src="/images/demo/chevron-down.svg"
            width="22"
            height="22"
            alt=""
          />
        </button>
        <MovieTicket className="featured__buy" movie={selected} />
        <button
          className="featured__arrow"
          type="button"
          aria-label="Phim tiếp theo"
          onClick={() => setSelected(movieAtOffset(1))}
        >
          <img
            className="-rotate-90"
            src="/images/demo/chevron-down.svg"
            width="22"
            height="22"
            alt=""
          />
        </button>
      </div>
    </section>
  );
}
