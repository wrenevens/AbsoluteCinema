// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { customerBookingsApi, type BookingTicket } from '../customer/api/bookings';
import { ticketPath, ticketQueryKey } from '../features/booking/tickets';
import { ApiError } from '../services/apiClient';
import { PaymentResultPage } from './PaymentResultPage';

vi.mock('../customer/api/bookings', () => ({
  isGuestBooking: () => true,
  customerBookingsApi: { getGuest: vi.fn(), pay: vi.fn() },
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

const pendingTicket: BookingTicket = {
  id: '00000000-0000-4000-8000-000000000010',
  bookingCode: null,
  movieTitle: 'Phim thử nghiệm',
  posterUrl: null,
  cinemaName: 'Cinema Central',
  auditoriumName: 'Phòng 1',
  startsAt: '2026-12-15T15:00:00.000Z',
  endsAt: '2026-12-15T17:00:00.000Z',
  serverTime: '2026-12-15T13:09:58.000Z',
  expiresAt: '2026-12-15T13:10:00.000Z',
  ticketStatus: 'pending',
  paymentStatus: 'pending',
  totalAmount: 100_000,
  canCancel: false,
  cancelUntil: null,
  refundStatus: null,
  seats: [{ rowNo: 1, colNo: 2 }],
  combos: [],
};

it.each(['simulated', 'ap-bank'] as const)(
  'stops offering %s payment at the deadline',
  async (mode) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-15T14:00:00.000Z'));
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    const ticket: BookingTicket = {
      ...pendingTicket,
      paymentMethod: mode,
      payment:
        mode === 'ap-bank'
          ? {
              status: 'pending',
              cancelRequested: false,
              qr: { payload: 'ap-bank-test', bankUrl: 'https://bank.example.test/?pay=test' },
            }
          : null,
    };
    vi.mocked(customerBookingsApi.getGuest).mockResolvedValue({
      ...ticket,
      serverTime: pendingTicket.expiresAt!,
      ...(mode === 'ap-bank'
        ? { paymentStatus: 'reconciling' }
        : { ticketStatus: 'expired', paymentStatus: 'unconfirmed' }),
    });
    client.setQueryData([...ticketQueryKey, 'guest', 'detail', ticket.id], ticket);
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[ticketPath(ticket.id)]}>
          <PaymentResultPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const paymentAction =
      mode === 'ap-bank'
        ? { role: 'link', name: 'Mở AP Bank để thanh toán' }
        : { role: 'button', name: 'Xác nhận thanh toán giả lập' };
    expect(screen.getByRole(paymentAction.role, { name: paymentAction.name })).toBeTruthy();
    expect(screen.getByRole('timer').querySelector('time')?.textContent).toBe('00:02');
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(screen.getByRole('timer').querySelector('time')?.textContent).toBe('00:01');
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(screen.queryByRole(paymentAction.role, { name: paymentAction.name })).toBeNull();
    expect(screen.getByText('Đã hết thời gian thanh toán.')).toBeTruthy();
    expect(customerBookingsApi.getGuest).toHaveBeenCalledTimes(1);
    expect(Boolean(screen.queryByRole('link', { name: 'Chọn suất chiếu' }))).toBe(
      mode === 'simulated',
    );
    cleanup();
    client.clear();
  },
);

it('refreshes the booking when the server rejects a late payment', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  const expiresAt = '2026-12-15T13:15:00.000Z';
  const ticket: BookingTicket = {
    ...pendingTicket,
    paymentMethod: 'simulated',
    expiresAt,
  };
  vi.mocked(customerBookingsApi.pay).mockRejectedValue(new ApiError(409, 'CHECKOUT_EXPIRED'));
  vi.mocked(customerBookingsApi.getGuest).mockResolvedValue({
    ...ticket,
    serverTime: expiresAt,
    ticketStatus: 'expired',
    paymentStatus: 'unconfirmed',
  });
  client.setQueryData([...ticketQueryKey, 'guest', 'detail', ticket.id], ticket);

  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[ticketPath(ticket.id)]}>
        <PaymentResultPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận thanh toán giả lập' }));

  await waitFor(() => expect(customerBookingsApi.getGuest).toHaveBeenCalledTimes(1));
  expect(await screen.findByText('Đã hết thời gian thanh toán.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Xác nhận thanh toán giả lập' })).toBeNull();
  client.clear();
});
