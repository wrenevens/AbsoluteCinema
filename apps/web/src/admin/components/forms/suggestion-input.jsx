import { Popover } from '@base-ui/react/popover';
import { useRef, useState } from 'react';
import { Input } from '@/admin/components/ui/input';
import {
  SuggestionList,
  suggestionSearchKey,
  useSuggestionList,
} from '@/components/SearchSuggestions';

export function SuggestionInput({ label, suggestions, defaultValue = '', ...props }) {
  const input = useRef(null);
  const [value, setValue] = useState(defaultValue);
  const [query, setQuery] = useState(null);
  const term = suggestionSearchKey(query ?? '');
  const options =
    query === null || props.disabled
      ? []
      : suggestions.filter((suggestion) => suggestionSearchKey(suggestion).includes(term));
  const list = useSuggestionList(options.length);

  function close() {
    setQuery(null);
    list.reset();
  }

  function select(option) {
    setValue(option);
    close();
  }

  function handleKeyDown(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape' && options.length) {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'Enter' && options[list.active] !== undefined) {
      event.preventDefault();
      select(options[list.active]);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (query === null && suggestions.length) {
        event.preventDefault();
        setQuery('');
      } else if (options.length) {
        event.preventDefault();
        list.move(event.key === 'ArrowDown' ? 1 : -1);
      }
    }
  }

  return (
    <div>
      <Popover.Root
        open={options.length > 0}
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <Input
          {...props}
          {...list.inputAttributes}
          ref={input}
          type="text"
          autoComplete="off"
          value={value}
          onFocus={() => setQuery('')}
          onBlur={close}
          onChange={(event) => {
            const next = event.target.value;
            setValue(next);
            setQuery(next);
            list.reset();
          }}
          onKeyDown={handleKeyDown}
        />
        <Popover.Portal>
          <Popover.Positioner
            anchor={input}
            sideOffset={4}
            align="start"
            className="z-[70] w-(--anchor-width) max-w-(--available-width) data-[anchor-hidden]:invisible"
          >
            <Popover.Popup
              initialFocus={false}
              finalFocus={false}
              role="presentation"
              className="rounded-lg border border-input bg-card text-card-foreground shadow-sm"
            >
              <SuggestionList
                id={list.id}
                label={label}
                active={list.active}
                options={options}
                optionKey={(option) => option}
                renderOption={(option) => option}
                onSelect={select}
                className="max-h-[min(10rem,var(--available-height))] overflow-y-auto overscroll-contain p-1 text-sm [&>li]:cursor-pointer [&>li]:rounded-md [&>li]:px-2 [&>li]:py-1.5 [&>li:hover]:bg-accent [&>li[aria-selected=true]]:bg-accent"
              />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
