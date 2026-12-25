import { useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { CalendarDays } from 'lucide-react';
import { Input } from '@/admin/components/ui/input';
import { VietnamTimePicker } from '@/admin/components/forms/vietnam-time-picker';
import { YearCalendar, todayInCinema } from '@/components/YearCalendar';
import { formatDate, parseVietnamDate } from '@/lib/format';

export function VietnamDatePicker({ label, date, time, disabled, onSelect }) {
  const [open, setOpen] = useState(false);
  const [selection, setSelection] = useState(null);
  const choosingTime = selection?.choosingTime ?? false;

  function changeOpen(next) {
    setOpen(next);
    if (!next) setSelection(null);
  }

  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <Dialog.Trigger
        type="button"
        aria-label={label}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-md text-neutral-600 hover:bg-accent disabled:opacity-60"
        disabled={disabled}
      >
        <CalendarDays size={18} aria-hidden="true" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[70] bg-neutral-900/40" />
        <Dialog.Popup
          className={`fixed top-1/2 left-1/2 z-[70] max-h-[85dvh] w-[calc(100%-2rem)] -translate-1/2 overflow-y-auto rounded-2xl border bg-card p-4 text-foreground shadow-lg ${choosingTime ? 'max-w-lg' : 'max-w-3xl'}`}
        >
          <div className="mb-3 flex items-center justify-between gap-3">
            <Dialog.Title className="font-semibold">
              {choosingTime ? 'Chọn giờ và phút' : label}
            </Dialog.Title>
            <Dialog.Close type="button" className="rounded-md px-3 py-2 hover:bg-accent">
              Đóng
            </Dialog.Close>
          </div>
          {choosingTime ? (
            <VietnamTimePicker
              dateLabel={formatDate(selection.date)}
              initialTime={time}
              onBack={() => setSelection({ ...selection, choosingTime: false })}
              onConfirm={(selectedTime) => {
                onSelect(selection.date, selectedTime);
                changeOpen(false);
              }}
            />
          ) : (
            <YearCalendar
              selected={selection?.date || date || todayInCinema()}
              onSelect={(value) => {
                if (time !== undefined) {
                  setSelection({ date: value, choosingTime: true });
                } else {
                  onSelect(value);
                  changeOpen(false);
                }
              }}
              label={label}
            />
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function VietnamDateInput({ defaultValue, pickerLabel, disabled, className, ...props }) {
  const [value, setValue] = useState(() => (defaultValue ? formatDate(defaultValue) : ''));

  return (
    <div className="relative min-w-0">
      <Input
        {...props}
        type="text"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="dd/MM/yyyy"
        autoComplete="off"
        disabled={disabled}
        className={className ? `pr-12 ${className}` : 'pr-12'}
      />
      <VietnamDatePicker
        label={pickerLabel}
        date={parseVietnamDate(value)}
        disabled={disabled}
        onSelect={(date) => setValue(formatDate(date))}
      />
    </div>
  );
}
