import { useQuery } from '@tanstack/react-query';
import { Film, Search } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useNavigate } from 'react-router';
import { moviePath, movieSuggestions } from '../features/movies/queries';
import { MoviePoster } from './MoviePoster';

export function MovieSearch({ initialSearch }: { initialSearch: string }) {
  const navigate = useNavigate();
  const searchId = useId();
  const listId = useId();
  const [value, setValue] = useState(initialSearch);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [debounced, setDebounced] = useState('');
  const term = value.trim();
  const visible = open && term.length > 0 && [...term].length <= 100;

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(term), 250);
    return () => window.clearTimeout(timer);
  }, [term]);

  const suggestions = useQuery({
    ...movieSuggestions(debounced),
    enabled: visible && term === debounced,
  });
  const options = term === debounced ? (suggestions.data ?? []) : [];
  const popupOpen = visible && options.length > 0;
  const activeId = popupOpen && options[active] ? `${listId}-${active}` : undefined;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  function selectMovie(id: string) {
    setOpen(false);
    void navigate(moviePath(id));
  }

  return (
    <form
      className="cinema-search"
      role="search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (options[active]) selectMovie(options[active].id);
        else if (term) {
          setOpen(false);
          void navigate({
            pathname: '/',
            search: new URLSearchParams({ search: term }).toString(),
            hash: '#movie-catalog',
          });
        }
      }}
    >
      <div className="cinema-search__field">
        <Search className="search-icon" aria-hidden="true" />
        <label className="cinema-sr-only" htmlFor={searchId}>
          Tìm phim
        </label>
        <input
          id={searchId}
          type="search"
          role="combobox"
          placeholder="Tìm phim"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={popupOpen}
          aria-controls={popupOpen ? listId : undefined}
          aria-activedescendant={activeId}
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setValue(event.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'Escape' && visible) {
              event.preventDefault();
              setOpen(false);
              setActive(-1);
            }
            if (options.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
              event.preventDefault();
              setOpen(true);
              const next = event.key === 'ArrowDown' ? active + 1 : active < 0 ? -1 : active - 1;
              setActive((next + options.length) % options.length);
            }
          }}
        />
      </div>
      {visible && (
        <div className="cinema-search__suggestions">
          {popupOpen && (
            <ul id={listId} role="listbox" aria-label="Phim gợi ý">
              {options.map((movie, index) => (
                <li
                  className="cinema-search__movie"
                  id={`${listId}-${index}`}
                  role="option"
                  key={movie.id}
                  aria-selected={index === active}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selectMovie(movie.id)}
                >
                  <span className="cinema-search__poster" aria-hidden="true">
                    <MoviePoster url={movie.posterUrl} alt="" lazy fallback={<Film size={16} />} />
                  </span>
                  <span>{movie.title}</span>
                </li>
              ))}
            </ul>
          )}
          {(suggestions.isPending || term !== debounced) && <p role="status">Đang tìm phim…</p>}
          {term === debounced && suggestions.isError && (
            <p role="status">Không tải được gợi ý. Nhấn Enter để tìm trong danh mục.</p>
          )}
          {term === debounced && suggestions.isSuccess && options.length === 0 && (
            <p role="status">Không có gợi ý. Nhấn Enter để xem kết quả tìm kiếm.</p>
          )}
        </div>
      )}
    </form>
  );
}
