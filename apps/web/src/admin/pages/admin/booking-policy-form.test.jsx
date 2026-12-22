// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { request } from '@/admin/api/http-client';
import { BookingPolicyForm, saveBookingPolicy } from './booking-policy-form';

vi.mock('@/admin/api/http-client', () => ({ request: vi.fn() }));
const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('@/admin/components/feedback/toast', () => ({ useToast: () => ({ push }) }));

const policy = {
  paidCancellationEnabled: true,
  cancellationCutoffMinutes: 120,
  refundPercent: 50,
};

function renderPolicyForm() {
  const router = createMemoryRouter(
    [{ path: '/admin/settings', element: <BookingPolicyForm />, action: saveBookingPolicy }],
    { initialEntries: ['/admin/settings'] },
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  request.mockResolvedValueOnce(policy);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('constrains the refund percentage to the permitted range', async () => {
  renderPolicyForm();
  const refund = await screen.findByRole('spinbutton', { name: 'Tỉ lệ hoàn tiền (%)' });
  fireEvent.change(refund, { target: { value: '101' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu chính sách hủy vé' }));
  const error = await screen.findByText('Nhập tỉ lệ hoàn tiền từ 0 đến 100 theo số nguyên.');
  expect(refund.getAttribute('aria-describedby')).toBe(error.id);
  expect(refund.getAttribute('aria-invalid')).toBe('true');
  expect(request).toHaveBeenCalledTimes(1);
});

it('submits numeric values and displays a server rejection', async () => {
  request.mockRejectedValueOnce(new Error('Could not update the policy.'));
  renderPolicyForm();
  const refund = await screen.findByRole('spinbutton', { name: 'Tỉ lệ hoàn tiền (%)' });
  fireEvent.change(refund, { target: { value: '75' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu chính sách hủy vé' }));
  expect((await screen.findByRole('alert')).textContent).toBe('Không lưu được chính sách hủy vé.');
  expect(request).toHaveBeenLastCalledWith('/admin/booking-policy', {
    method: 'PUT',
    body: JSON.stringify({ ...policy, refundPercent: 75 }),
    signal: expect.anything(),
  });
  expect(refund.value).toBe('75');
});

it('associates API validation errors with the field and lets the user retry', async () => {
  const error = Object.assign(new Error('Invalid request data.'), {
    details: [{ field: 'refundPercent', message: 'Invalid refund percentage.' }],
  });
  request.mockRejectedValueOnce(error).mockResolvedValueOnce({ ...policy, refundPercent: 25 });
  renderPolicyForm();
  const refund = await screen.findByRole('spinbutton', { name: 'Tỉ lệ hoàn tiền (%)' });
  fireEvent.change(refund, { target: { value: '75' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu chính sách hủy vé' }));
  const issue = await screen.findByText('Nhập tỉ lệ hoàn tiền từ 0 đến 100 theo số nguyên.');
  expect(refund.getAttribute('aria-describedby')).toBe(issue.id);
  expect(refund.value).toBe('75');

  const saveButton = await screen.findByRole('button', { name: 'Lưu chính sách hủy vé' });
  await waitFor(() => expect(saveButton.disabled).toBe(false));
  fireEvent.change(refund, { target: { value: '25' } });
  fireEvent.click(saveButton);
  await waitFor(() => expect(push).toHaveBeenCalledWith('Đã lưu chính sách hủy vé.', 'success'));
  expect(request).toHaveBeenLastCalledWith('/admin/booking-policy', {
    method: 'PUT',
    body: JSON.stringify({ ...policy, refundPercent: 25 }),
    signal: expect.anything(),
  });
  expect(screen.queryByText('Nhập tỉ lệ hoàn tiền từ 0 đến 100 theo số nguyên.')).toBeNull();
  expect(refund.value).toBe('25');
});
