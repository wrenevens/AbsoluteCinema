import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router';
import { featuredMovies, movieDetailPath, type Movie } from '../../data/movies';

function normalizeSearch(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('đ', 'd')
    .trim()
    .replace(/\s+/g, ' ');
}

export function MovieSearch() {
  const navigate = useNavigate();
  const searchId = useId();
  const suggestionsId = useId();
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const searchTerm = normalizeSearch(query);
  const suggestions = searchTerm
    ? featuredMovies.filter((movie) => normalizeSearch(movie.title).includes(searchTerm))
    : [];
  const showSuggestions = searchOpen && searchTerm.length > 0;
  const activeSuggestionId =
    showSuggestions && suggestions[activeSuggestion]
      ? `${suggestionsId}-${activeSuggestion}`
      : undefined;

  useEffect(() => {
    if (activeSuggestionId) {
      document.getElementById(activeSuggestionId)?.scrollIntoView({ block: 'nearest' });
    }
  }, [activeSuggestionId]);

  function selectMovie(movie: Movie) {
    setQuery('');
    setSearchOpen(false);
    setActiveSuggestion(-1);
    void navigate(movieDetailPath(movie));
  }

  function handleSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;

    if (event.key === 'Enter') {
      event.preventDefault();
      submitSearch();
    }

    if (event.key === 'Escape') {
      setSearchOpen(false);
      setActiveSuggestion(-1);
    }

    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && suggestions.length) {
      event.preventDefault();
      setSearchOpen(true);
      const next = event.key === 'ArrowDown' ? activeSuggestion + 1 : activeSuggestion - 1;
      setActiveSuggestion(next < 0 ? suggestions.length - 1 : next % suggestions.length);
    }
  }

  function submitSearch() {
    const exactMatch = suggestions.find((movie) => normalizeSearch(movie.title) === searchTerm);
    const movie = suggestions[activeSuggestion] ?? exactMatch ?? suggestions[0];
    if (movie) selectMovie(movie);
    else setSearchOpen(true);
  }

  return (
    <form
      className="demo-search relative min-w-0"
      role="search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setSearchOpen(false);
      }}
      onSubmit={(event) => {
        event.preventDefault();
        submitSearch();
      }}
    >
      <label className="sr-only" htmlFor={searchId}>
        Tìm Kiếm
      </label>
      <div className="demo-search__field flex items-center">
        <img src="/images/demo/search.svg" width="22" height="22" alt="" />
        <input
          id={searchId}
          type="search"
          role="combobox"
          placeholder="Tìm Kiếm"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={showSuggestions}
          aria-controls={showSuggestions ? suggestionsId : undefined}
          aria-activedescendant={activeSuggestionId}
          value={query}
          onFocus={() => setSearchOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setSearchOpen(true);
            setActiveSuggestion(-1);
          }}
          onKeyDown={handleSearchKey}
        />
      </div>
      {showSuggestions && (
        <div className="demo-search__suggestions">
          <ul id={suggestionsId} role="listbox" aria-label="Phim gợi ý">
            {suggestions.map((movie, index) => (
              <li
                key={movie.id}
                id={`${suggestionsId}-${index}`}
                role="option"
                aria-selected={index === activeSuggestion}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectMovie(movie)}
              >
                <span className="demo-search__poster">
                  <img src={movie.poster} width="48" height="68" alt="" />
                  <span className="demo-search__age">{movie.age}</span>
                </span>
                <span>{movie.title}</span>
              </li>
            ))}
          </ul>
          {suggestions.length === 0 && <p role="status">Không tìm thấy phim.</p>}
        </div>
      )}
    </form>
  );
}
