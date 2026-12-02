import type { Movie } from '../../data/movies';

export function TicketMoviePoster({ title, poster }: Pick<Movie, 'title' | 'poster'>) {
  return (
    <section className="ticket-movie" aria-labelledby="ticket-movie-title">
      <h2 id="ticket-movie-title">{title}</h2>
      <img src={poster} alt={`Poster phim ${title}`} />
    </section>
  );
}
