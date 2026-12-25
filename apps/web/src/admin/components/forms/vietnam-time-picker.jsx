import { useLayoutEffect, useRef, useState } from 'react';
import { Button } from '@/admin/components/ui/button';
import {
  TimePicker,
  TimePickerColumn,
  TimePickerColumns,
  TimePickerPanel,
  formatTimeValue,
  parseTimeValue,
} from '@/components/reui/time-picker';

export function VietnamTimePicker({ dateLabel, initialTime, onBack, onConfirm }) {
  const [time, setTime] = useState(() => {
    const value = parseTimeValue(initialTime);
    return value ? formatTimeValue(value) : '00:00';
  });
  const columns = useRef(null);

  useLayoutEffect(() => {
    columns.current?.querySelector('[role="listbox"]')?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">{dateLabel} · Giờ Việt Nam</p>
      <TimePicker value={time} onValueChange={setTime} aria-label="Chọn giờ và phút">
        <TimePickerPanel className="w-full rounded-xl border">
          <TimePickerColumns ref={columns}>
            <TimePickerColumn type="hour" label="Giờ" selectOnScroll />
            <TimePickerColumn type="minute" label="Phút" selectOnScroll />
          </TimePickerColumns>
        </TimePickerPanel>
      </TimePicker>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={onBack}>
          Chọn lại ngày
        </Button>
        <Button type="button" onClick={() => onConfirm(time)}>
          Xác nhận giờ
        </Button>
      </div>
    </div>
  );
}
