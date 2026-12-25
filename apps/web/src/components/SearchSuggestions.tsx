import { useEffect, useId, useState, type Key, type ReactNode } from 'react';

export function suggestionSearchKey(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('đ', 'd')
    .trim()
    .replace(/\s+/g, ' ');
}

export function useSuggestionList(count: number) {
  const id = useId();
  const [active, setActive] = useState(-1);
  const activeId = active >= 0 && active < count ? `${id}-${active}` : undefined;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  return {
    id,
    active,
    inputAttributes: {
      role: 'combobox',
      'aria-autocomplete': 'list' as const,
      'aria-expanded': count > 0,
      'aria-controls': count > 0 ? id : undefined,
      'aria-activedescendant': activeId,
    },
    reset: () => setActive(-1),
    move: (direction: 1 | -1) =>
      setActive((index) =>
        index < 0 && direction === -1 ? count - 1 : (index + direction + count) % count,
      ),
  };
}

export function SuggestionList<T>({
  id,
  label,
  active,
  options,
  optionKey,
  renderOption,
  onSelect,
  className,
}: {
  id: string;
  label: string;
  active: number;
  options: readonly T[];
  optionKey: (option: T) => Key;
  renderOption: (option: T) => ReactNode;
  onSelect: (option: T) => void;
  className?: string;
}) {
  return (
    <ul id={id} role="listbox" aria-label={label} className={className}>
      {options.map((option, index) => (
        <li
          id={`${id}-${index}`}
          key={optionKey(option)}
          role="option"
          aria-selected={index === active}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onSelect(option)}
        >
          {renderOption(option)}
        </li>
      ))}
    </ul>
  );
}
