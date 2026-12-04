import { mediaUrl } from '../services/apiClient';
import type { Movie } from '../types';

export function FeaturedMoviesBackdrop({
  movies,
  centerId,
}: {
  movies: readonly Pick<Movie, 'id' | 'posterUrl'>[];
  centerId: string;
}) {
  return (
    <div className="featured-movies__backdrop" aria-hidden="true">
      <div className="featured-movies__backdrop-images">
        {movies.map(({ id, posterUrl }) => {
          const src = mediaUrl(posterUrl);
          if (!src) return null;

          return (
            <div
              key={id}
              className="featured-movies__backdrop-image"
              data-movie-id={id}
              data-active={id === centerId ? '' : undefined}
              style={{ backgroundImage: `url(${JSON.stringify(src)})` }}
            />
          );
        })}
      </div>
    </div>
  );
}
