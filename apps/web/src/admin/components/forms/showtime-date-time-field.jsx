import { useId } from 'react';
import { FormField } from '@/admin/components/forms/form-field';
import { Input } from '@/admin/components/ui/input';
import { VietnamDatePicker } from '@/admin/components/forms/vietnam-date-input';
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
  const [date, time = ''] = field.value.trim().split(/\s+/);

  return (
    <div className="relative min-w-0">
      <Input
        {...inputProps}
        {...field}
        onChange={(event) => field.onChange(event.target.value)}
        type="text"
        placeholder="dd/MM/yyyy HH:mm"
        autoComplete="off"
        className="pr-12"
        required
        disabled={disabled}
      />
      <VietnamDatePicker
        label={pickerLabel}
        date={parseShowtimeDate(date)}
        time={time}
        disabled={disabled}
        onSelect={(value, selectedTime) =>
          field.onChange(`${formatShowtimeDate(value)} ${selectedTime}`)
        }
      />
    </div>
  );
}
