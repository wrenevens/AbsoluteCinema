// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { FormField } from '@/admin/components/forms/form-field';
import { VietnamDateInput } from './vietnam-date-input';
import { ShowtimeDateTimeField } from './showtime-date-time-field';

afterEach(cleanup);

it('shows an ISO date as dd/MM/yyyy and selects a date in the Vietnamese calendar', async () => {
  render(
    <FormField label="Ngày khởi chiếu" htmlFor="release">
      <VietnamDateInput
        name="releaseDate"
        defaultValue="2026-12-22"
        pickerLabel="Chọn ngày khởi chiếu"
      />
    </FormField>,
  );
  const input = screen.getByRole('textbox', { name: 'Ngày khởi chiếu' });
  expect(input.value).toBe('22/12/2026');
  fireEvent.click(screen.getByRole('button', { name: 'Chọn ngày khởi chiếu' }));
  const date = await screen.findByRole('button', { name: '25, tháng 12, năm 2026' });
  fireEvent.click(date);
  expect(input.value).toBe('25/12/2026');
});

it('associates the showtime label and error with the text input', () => {
  render(
    <ShowtimeDateTimeField
      label="Giờ bắt đầu"
      pickerLabel="Chọn ngày bắt đầu"
      field={{ name: 'startsAt', value: '', onChange: () => {} }}
      error="Nhập ngày giờ bắt đầu."
    />,
  );
  const input = screen.getByRole('textbox', { name: /Giờ bắt đầu/ });
  expect(input.getAttribute('aria-invalid')).toBe('true');
  expect(input.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id);
});
