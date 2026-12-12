import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { Cinema } from '../features/booking/venues';
import '../styles/cinema-venue-search.css';

const suggestionLimit = 6;

function searchKey(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('đ', 'd')
    .trim()
    .replace(/\s+/g, ' ');
}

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
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const selectedName = cinemas.find(({ id }) => id === selectedId)?.name ?? '';
  const term = searchKey(draft ?? '');
  const options = term
    ? cinemas.filter(({ name }) => searchKey(name).includes(term)).slice(0, suggestionLimit)
    : [];
  const activeId = options[active] ? `${listId}-${active}` : undefined;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  function dismiss() {
    setDraft(null);
    setActive(-1);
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
      const option = options[active] ?? options[0];
      if (option) choose(option.id);
    }
    if (options.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      const next = event.key === 'ArrowDown' ? active + 1 : active < 0 ? -1 : active - 1;
      setActive((next + options.length) % options.length);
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
          role="combobox"
          placeholder="Tìm tên rạp"
          autoComplete="off"
          enterKeyHint="search"
          aria-autocomplete="list"
          aria-expanded={options.length > 0}
          aria-controls={options.length ? listId : undefined}
          aria-activedescendant={activeId}
          value={draft ?? selectedName}
          onChange={(event) => {
            const value = event.target.value;
            setDraft(value);
            setActive(-1);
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
            <ul id={listId} role="listbox" aria-label="Rạp gợi ý">
              {options.map(({ id, name, city }, index) => (
                <li
                  id={`${listId}-${index}`}
                  key={id}
                  role="option"
                  aria-selected={index === active}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(id)}
                >
                  {name}
                  <small>{city}</small>
                </li>
              ))}
            </ul>
          ) : (
            <p role="status">Không tìm thấy rạp.</p>
          )}
        </div>
      )}
    </div>
  );
}
