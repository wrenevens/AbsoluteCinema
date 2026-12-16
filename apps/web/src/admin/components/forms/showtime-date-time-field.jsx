import { useId, useRef } from 'react';
import { CalendarDays } from 'lucide-react';
import { FormField } from '@/admin/components/forms/form-field';
import { Input } from '@/admin/components/ui/input';
import { formatShowtimeDate, parseShowtimeDate } from '@/admin/lib/showtimes';

export function ShowtimeDateTimeField({ label, pickerLabel, field, error, disabled }) {
  const id = useId();
  return (
    <FormField label={label} htmlFor={id} required error={error}>
      <ShowtimeDateTimeInput field={field} pickerLabel={pickerLabel} disabled={disabled} />
    </FormField>
  );
}

function ShowtimeDateTimeInput({ field, pickerLabel, disabled, ...inputProps }) {
  const picker = useRef(null);
  const textField = useRef(null);
  const supportsPicker =
    typeof HTMLInputElement !== 'undefined' && 'showPicker' in HTMLInputElement.prototype;
  const date = parseShowtimeDate(field.value.trim().split(/\s+/)[0]);

  return (
    <div className="relative min-w-0">
      <Input
        {...inputProps}
        type="text"
        name={field.name}
        value={field.value}
        onChange={field.onChange}
        onBlur={field.onBlur}
        ref={(element) => {
          textField.current = element;
          field.ref(element);
        }}
        placeholder="dd/MM/yyyy HH:mm"
        autoComplete="off"
        className={supportsPicker ? 'pr-12' : undefined}
        required
        disabled={disabled}
      />
      {supportsPicker && (
        <div className="absolute inset-y-0 right-0 flex w-11 items-center justify-center">
          <input
            ref={picker}
            type="date"
            value={date}
            min="0001-01-01"
            max="9999-12-31"
            tabIndex={-1}
            aria-hidden="true"
            className="pointer-events-none absolute size-8 opacity-0"
            disabled={disabled}
            onChange={(event) => {
              if (!event.target.value) return;
              const time = field.value.trim().replace(/^\S+\s*/, '');
              field.onChange(`${formatShowtimeDate(event.target.value)} ${time}`);
              textField.current?.focus();
            }}
          />
          <button
            type="button"
            aria-label={pickerLabel}
            className="grid size-9 place-items-center rounded-md text-neutral-600 hover:bg-accent disabled:opacity-60"
            disabled={disabled}
            onClick={() => {
              try {
                picker.current?.showPicker();
              } catch {
                textField.current?.focus();
              }
            }}
          >
            <CalendarDays size={18} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
