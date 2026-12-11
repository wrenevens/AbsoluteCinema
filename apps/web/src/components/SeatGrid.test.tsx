// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { SeatLayout } from '../customer/api/venues';
import type { SeatStatus } from '../customer/api/showtimes';
import { SeatGrid } from './SeatGrid';

afterEach(cleanup);

const layout: SeatLayout = {
  auditoriumId: 'room',
  width: 4,
  height: 1,
  seats: [
    { id: 'available', rowNo: 1, colNo: 1, type: 'regular' },
    { id: 'booked', rowNo: 1, colNo: 2, type: 'vip' },
    { id: 'selected', rowNo: 1, colNo: 3, type: 'couple' },
  ],
};

it('allows selection of available seats and disables booked seats', () => {
  const onToggle = vi.fn();
  const status = new Map<string, SeatStatus>([['booked', 'booked']]);
  render(<SeatGrid layout={layout} status={status} selection={{ ids: ['selected'], onToggle }} />);

  const booked = screen.getByRole<HTMLButtonElement>('button', { name: /A2.*đã được đặt/ });
  expect(booked.disabled).toBe(true);
  expect(screen.getByRole('button', { name: /A3/, pressed: true })).toBeTruthy();
  fireEvent.click(booked);
  fireEvent.click(screen.getByRole('button', { name: /A1.*Ghế trống/ }));
  expect(onToggle).toHaveBeenCalledExactlyOnceWith('available');
});
