// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { request } from '@/admin/api/http-client';
import { AuthProvider } from '@/admin/app/auth-context';
import { ApiError } from '@/services/apiClient';
import { BookingDetailPage } from './booking-pages';

vi.mock('@/admin/api/http-client', () => ({ request: vi.fn() }));
vi.mock('@/admin/api/catalog-context', () => ({ useAdminCatalog: () => ({ branches: [] }) }));
vi.mock('@/admin/components/feedback/toast', () => ({ useToast: () => ({ push: vi.fn() }) }));

const bookingPath = '/admin/bookings/booking-id';
const cancelPath = bookingPath + '/cancel';
const listKey = ['admin', 'bookings', { status: 'paid' }];
const paid = {
  bookingCode: '1234567890',
  status: 'paid',
  seats: [],
  combos: [],
  cancelUntil: '2030-01-01T12:00:00.000Z',
  cancellationPending: false,
};
const cancelled = { ...paid, status: 'cancelled', cancelUntil: null, refundAmount: 50_000 };

function renderBooking(role = 'admin') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(listKey, { items: [paid] });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[bookingPath]}>
        <AuthProvider profile={{ role, cinemaId: null }}>
          <Routes>
            <Route path="/admin/bookings/:id" element={<BookingDetailPage />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  request.mockReset();
});

it('only sends cancellation after confirmation and refreshes booking data', async () => {
  request.mockResolvedValueOnce(paid).mockResolvedValueOnce(cancelled).mockResolvedValue(cancelled);
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  const client = renderBooking();
  const button = await screen.findByRole('button', { name: 'Hủy đơn đặt vé' });
  fireEvent.click(button);
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining(paid.bookingCode));
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.click(button);
  expect(await screen.findByText('Đã hủy', { exact: true })).toBeTruthy();
  expect(await screen.findByText('Số tiền hoàn', { exact: true })).toBeTruthy();
  expect(request).toHaveBeenCalledWith(cancelPath, { method: 'POST' });
  expect(client.getQueryState(listKey)?.isInvalidated).toBe(true);
  expect(screen.queryByRole('button', { name: 'Hủy đơn đặt vé' })).toBeNull();
});

it('refreshes eligibility after a cancellation rejected by Core', async () => {
  request
    .mockResolvedValueOnce(paid)
    .mockRejectedValueOnce(new ApiError(409, 'BOOKING_NOT_CANCELLABLE'))
    .mockResolvedValue({ ...paid, cancelUntil: null });
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  renderBooking();
  fireEvent.click(await screen.findByRole('button', { name: 'Hủy đơn đặt vé' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/không còn đủ điều kiện hủy/);
  expect(screen.getByText('Đã thanh toán', { exact: true })).toBeTruthy();
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Hủy đơn đặt vé' })).toBeNull());
});

it('keeps an eligible booking read-only for a cinema manager', async () => {
  request.mockResolvedValue(paid);
  renderBooking('manager');
  expect(await screen.findByRole('heading', { name: `Đặt vé ${paid.bookingCode}` })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Hủy đơn đặt vé' })).toBeNull();
});
