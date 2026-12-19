import { useQuery } from '@tanstack/react-query';
import { Funnel } from 'lucide-react';
import { useId, useState } from 'react';
import {
  cinemaCities,
  emptyShowtimeFilters,
  parseShowtimeRange,
  showtimeFormats,
  type ShowtimeFilters,
} from '../features/booking/showtimeFilters';
import { bookingCinemas } from '../features/booking/venues';
import { ageRatings } from '../types';
import { CinemaSearch } from './CinemaSearch';
import '../styles/movie-filters.css';

export type MovieFilterValues = ShowtimeFilters & {
  genreId: string;
  ageRating: string;
  sortBy: string;
};
const emptyFilters: MovieFilterValues = {
  ...emptyShowtimeFilters,
  genreId: '',
  ageRating: '',
  sortBy: '',
};

export function MovieFilters({
  genres,
  values,
  onApply,
}: {
  genres: ReadonlyMap<string, string>;
  values: MovieFilterValues;
  onApply: (filters: MovieFilterValues) => void;
}) {
  const filterId = useId();
  const dateHint = useId();
  const timeHint = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(values);
  const cinemas = useQuery({ ...bookingCinemas, enabled: open });
  const cities = cinemaCities(cinemas.data ?? []);
  const venues = cinemas.data?.filter(({ city }) => !draft.city || city.trim() === draft.city);
  const invalidDates = Boolean(draft.dates.trim() && !parseShowtimeRange(draft.dates, 'dates'));
  const invalidTimes = Boolean(draft.times.trim() && !parseShowtimeRange(draft.times, 'times'));
  const filterCount = Object.values(values).filter(Boolean).length;

  function change(field: keyof MovieFilterValues, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  return (
    <div className="catalog-filters">
      <button
        className="cinema-control catalog-filters__trigger"
        type="button"
        popoverTarget={filterId}
      >
        <Funnel size={20} aria-hidden="true" />
        Lọc{filterCount > 0 && ` (${filterCount})`}
      </button>
      <div
        className="catalog-filters__panel"
        id={filterId}
        popover="auto"
        role="group"
        aria-label="Bộ lọc phim"
        onBeforeToggle={(event) => {
          const opening = event.newState === 'open';
          setOpen(opening);
          if (opening) setDraft(values);
        }}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (invalidDates || invalidTimes) return;
            onApply({ ...draft, dates: draft.dates.trim(), times: draft.times.trim() });
            event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();
          }}
        >
          <div className="catalog-filters__row">
            <label>
              Thể loại
              <select
                value={draft.genreId}
                onChange={(event) => change('genreId', event.target.value)}
              >
                <option value="">Tất cả</option>
                {[...genres].map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Lứa tuổi
              <select
                value={draft.ageRating}
                onChange={(event) => change('ageRating', event.target.value)}
              >
                <option value="">Tất cả</option>
                {ageRatings.map((rating) => (
                  <option key={rating}>{rating}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Sắp xếp phim
            <select value={draft.sortBy} onChange={(event) => change('sortBy', event.target.value)}>
              <option value="">Mới thêm vào danh mục</option>
              <option value="recommended">Gợi ý cho bạn</option>
              <option value="score">Điểm cao nhất</option>
              <option value="releaseDate">Ngày khởi chiếu mới nhất</option>
            </select>
          </label>
          <fieldset>
            <legend>Lịch chiếu</legend>
            <div className="catalog-filters__row catalog-filters__ranges">
              <label>
                Khoảng ngày chiếu
                <input
                  type="text"
                  placeholder="DD/MM/YYYY–DD/MM/YYYY"
                  value={draft.dates}
                  aria-invalid={invalidDates || undefined}
                  aria-describedby={invalidDates ? dateHint : undefined}
                  onChange={(event) => change('dates', event.target.value)}
                />
                {invalidDates && (
                  <span id={dateHint}>Nhập ngày theo mẫu 01/12/2026–07/12/2026.</span>
                )}
              </label>
              <label>
                Khoảng giờ chiếu
                <input
                  type="text"
                  placeholder="12:00–15:00"
                  value={draft.times}
                  aria-invalid={invalidTimes || undefined}
                  aria-describedby={invalidTimes ? timeHint : undefined}
                  onChange={(event) => change('times', event.target.value)}
                />
                {invalidTimes && <span id={timeHint}>Nhập giờ theo mẫu 12:00–15:00.</span>}
              </label>
            </div>
            <div className="catalog-filters__row">
              <label>
                Tỉnh/thành
                <select
                  value={draft.city}
                  onChange={(event) => {
                    const city = event.target.value;
                    setDraft((current) => ({ ...current, city, cinema: '' }));
                  }}
                >
                  <option value="">Tất cả</option>
                  {cities.map((city) => (
                    <option key={city}>{city}</option>
                  ))}
                </select>
              </label>
              <label>
                Định dạng
                <select
                  value={draft.format}
                  onChange={(event) => change('format', event.target.value)}
                >
                  <option value="">Tất cả</option>
                  {showtimeFormats.map((format) => (
                    <option key={format}>{format}</option>
                  ))}
                </select>
              </label>
            </div>
            {venues && (
              <CinemaSearch
                key={draft.city}
                cinemas={venues}
                selectedId={draft.cinema}
                onSelect={(id) => change('cinema', id)}
              />
            )}
            {cinemas.isPending && <p role="status">Đang tải danh sách rạp…</p>}
            {cinemas.isError && (
              <div className="catalog-filters__error" role="status">
                <span>Không tải được danh sách rạp.</span>
                <button type="button" onClick={() => void cinemas.refetch()}>
                  Thử lại
                </button>
              </div>
            )}
          </fieldset>
          <div className="catalog-filters__actions">
            <button
              className="cinema-control"
              type="button"
              onClick={(event) => {
                setDraft(emptyFilters);
                onApply(emptyFilters);
                event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();
              }}
            >
              Xóa bộ lọc
            </button>
            <button className="cinema-control cinema-control--primary" type="submit">
              Áp dụng
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
