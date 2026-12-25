import { X } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import type { Cinema } from '../features/booking/venues';
import '../styles/cinema-venue-search.css';
import { SuggestionList, suggestionSearchKey, useSuggestionList } from './SearchSuggestions';

const suggestionLimit = 6;

export function CinemaSearch({
  cinemas,
  selectedId,
  onSelect,
}: {
  cinemas: readonly Cinema[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const selectedName = cinemas.find(({ id }) => id === selectedId)?.name ?? '';
  const term = suggestionSearchKey(draft ?? '');
  const options = term
    ? cinemas
        .filter(({ name }) => suggestionSearchKey(name).includes(term))
        .slice(0, suggestionLimit)
    : [];
  const suggestions = useSuggestionList(options.length);

  function dismiss() {
    setDraft(null);
    suggestions.reset();
  }

  function choose(id: string) {
    dismiss();
    onSelect(id);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape' && draft !== null) {
      event.preventDefault();
      dismiss();
    }
    if (event.key === 'Enter' && draft !== null) {
      event.preventDefault();
      const option = options[suggestions.active] ?? options[0];
      if (option) choose(option.id);
    }
    if (options.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      suggestions.move(event.key === 'ArrowDown' ? 1 : -1);
    }
  }

  return (
    <div
      className="cinema-search cinema-venue-search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) dismiss();
      }}
    >
      <label htmlFor={inputId}>Rạp</label>
      <div className="cinema-venue-search__control">
        <input
          ref={input}
          id={inputId}
          type="text"
          {...suggestions.inputAttributes}
          placeholder="Tìm tên rạp"
          autoComplete="off"
          enterKeyHint="search"
          value={draft ?? selectedName}
          onChange={(event) => {
            const value = event.target.value;
            setDraft(value);
            suggestions.reset();
            if (!value && selectedId) onSelect('');
          }}
          onKeyDown={handleKeyDown}
        />
        {selectedId && (
          <button
            className="cinema-venue-search__clear"
            type="button"
            aria-label="Bỏ lọc rạp"
            onClick={() => {
              choose('');
              input.current?.focus();
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {term && (
        <div className="cinema-search__suggestions cinema-venue-search__suggestions">
          {options.length ? (
            <SuggestionList
              id={suggestions.id}
              label="Rạp gợi ý"
              active={suggestions.active}
              options={options}
              optionKey={({ id }) => id}
              onSelect={({ id }) => choose(id)}
              renderOption={({ name, city }) => (
                <>
                  {name}
                  <small>{city}</small>
                </>
              )}
            />
          ) : (
            <p role="status">Không tìm thấy rạp.</p>
          )}
        </div>
      )}
    </div>
  );
}
