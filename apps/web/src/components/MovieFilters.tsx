import { useId } from 'react';
import { ageRatings } from '../types';

export function MovieFilters({
  genres,
  genreId,
  ageRating,
  onChange,
}: {
  genres: ReadonlyMap<string, string>;
  genreId: string;
  ageRating: string;
  onChange: (field: 'genreId' | 'ageRating', value: string) => void;
}) {
  const filterId = useId();
  const genreIdInput = useId();
  const ageRatingInput = useId();
  return (
    <div className="catalog-filters">
      <button className="cinema-control" type="button" popoverTarget={filterId}>
        Lọc phim
      </button>
      <div className="catalog-filters__panel" id={filterId} popover="auto" aria-label="Bộ lọc phim">
        <div>
          <label htmlFor={genreIdInput}>Thể loại</label>
          <select
            id={genreIdInput}
            value={genreId}
            onChange={(event) => onChange('genreId', event.target.value)}
          >
            <option value="">Tất cả thể loại</option>
            {[...genres].map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={ageRatingInput}>Lứa tuổi</label>
          <select
            id={ageRatingInput}
            value={ageRating}
            onChange={(event) => onChange('ageRating', event.target.value)}
          >
            <option value="">Tất cả lứa tuổi</option>
            {ageRatings.map((rating) => (
              <option key={rating}>{rating}</option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
