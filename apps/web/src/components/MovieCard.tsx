type MovieCardProps = { title: string; index: number; format?: string };

export function MovieCard({ title, index, format = '2D · IMAX' }: MovieCardProps) {
  return (
    <article className={`movie-card poster-${index}`}>
      <div className="poster-placeholder">
        <span>0{index}</span>
      </div>
      <div className="movie-info">
        <h3>{title}</h3>
        <p>Đang chiếu · {format}</p>
      </div>
    </article>
  );
}
