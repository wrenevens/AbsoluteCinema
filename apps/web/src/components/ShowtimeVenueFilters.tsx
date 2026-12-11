import type { Cinema } from '../features/booking/venues';
import { showtimeFormats } from '../features/booking/showtimeFilters';
import { CinemaSearch } from './CinemaSearch';

import type { ShowtimeVenueFilter } from '../features/booking/showtimeSelection';

export function ShowtimeVenueFilters({
  cities,
  city,
  cinemas,
  cinema,
  format,
  onFilter,
}: {
  cities: readonly string[];
  city: string;
  cinemas: readonly Cinema[];
  cinema: string;
  format: string;
  onFilter: (field: ShowtimeVenueFilter, value: string) => void;
}) {
  return (
    <div className="showtime-venue-filters" role="group" aria-label="Lọc suất chiếu">
      <label>
        Tỉnh/thành
        <select value={city} onChange={(event) => onFilter('city', event.target.value)}>
          <option value="">Tất cả tỉnh/thành</option>
          {cities.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <CinemaSearch
        key={city}
        cinemas={cinemas}
        selectedId={cinema}
        onSelect={(id) => onFilter('cinema', id)}
      />
      <label>
        Định dạng
        <select value={format} onChange={(event) => onFilter('format', event.target.value)}>
          <option value="">Tất cả định dạng</option>
          {showtimeFormats.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </label>
    </div>
  );
}
