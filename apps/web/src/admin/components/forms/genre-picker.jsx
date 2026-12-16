import { useState } from 'react';
import { Popover } from '@base-ui/react/popover';
import { ChevronDown } from 'lucide-react';
import { Input } from '@/admin/components/ui/input';
import { cn } from '@/admin/lib/utils';

function normalizeQuery(text) {
  return text.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd');
}

export function GenrePicker({
  id,
  name,
  label,
  options,
  defaultValue,
  disabled,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
}) {
  const [selected, setSelected] = useState(() => new Set(defaultValue));
  const [query, setQuery] = useState('');
  const normalizedQuery = normalizeQuery(query.trim());
  const visible = options.filter(([, text]) => normalizeQuery(text).includes(normalizedQuery));
  const chosen = options.filter(([value]) => selected.has(value));
  const summary = chosen.map(([, text]) => text).join(', ') || 'Chọn thể loại';
  const summaryId = `${id}-selection`;

  function toggle(value, checked) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(value);
      else next.delete(value);
      return next;
    });
  }

  return (
    <>
      <Popover.Root
        onOpenChange={(open) => {
          if (!open) setQuery('');
        }}
      >
        <Popover.Trigger
          type="button"
          id={id}
          disabled={disabled}
          aria-label={label}
          aria-invalid={invalid}
          aria-describedby={describedBy ? `${describedBy} ${summaryId}` : summaryId}
          className="flex h-(--control-height) w-full items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 text-left text-sm hover:border-neutral-300 disabled:opacity-60 aria-invalid:border-destructive"
        >
          <span
            id={summaryId}
            className={cn('truncate', !chosen.length && 'text-muted-foreground')}
            title={chosen.length ? summary : undefined}
          >
            {summary}
          </span>
          <ChevronDown aria-hidden="true" size={16} className="shrink-0 text-neutral-500" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner
            sideOffset={4}
            align="start"
            className="z-[70] w-(--anchor-width) max-w-(--available-width)"
          >
            <Popover.Popup className="flex max-h-[min(20rem,var(--available-height))] flex-col overflow-hidden rounded-xl border border-input bg-card text-card-foreground shadow-lg">
              <Popover.Title className="sr-only">{label}</Popover.Title>
              <div className="shrink-0 border-b p-2">
                <Input
                  type="search"
                  aria-label="Tìm thể loại"
                  placeholder="Tìm thể loại"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-2">
                {visible.length ? (
                  visible.map(([value, text]) => (
                    <label
                      key={value}
                      className="flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
                    >
                      <input
                        type="checkbox"
                        className="size-4 shrink-0 accent-primary-600"
                        checked={selected.has(value)}
                        onChange={(event) => toggle(value, event.target.checked)}
                      />
                      {text}
                    </label>
                  ))
                ) : (
                  <p role="status" className="p-2 text-sm text-muted-foreground">
                    Không tìm thấy thể loại.
                  </p>
                )}
              </div>
              <div className="flex shrink-0 justify-end border-t px-2 py-1">
                <Popover.Close
                  type="button"
                  className="min-h-9 rounded-md px-3 text-sm font-medium text-primary-700 hover:bg-accent"
                >
                  Xong
                </Popover.Close>
              </div>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      {chosen.map(([value]) => (
        <input key={value} type="hidden" name={name} value={value} disabled={disabled} />
      ))}
    </>
  );
}
