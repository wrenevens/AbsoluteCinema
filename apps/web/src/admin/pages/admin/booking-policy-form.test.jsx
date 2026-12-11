// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { request } from '@/admin/api/http-client';
import { BookingPolicyForm } from './booking-policy-form';

vi.mock('@/admin/api/http-client', () => ({ request: vi.fn() }));
vi.mock('@/admin/components/feedback/toast', () => ({ useToast: () => ({ push: vi.fn() }) }));

const policy = {
  paidCancellationEnabled: true,
  cancellationCutoffMinutes: 120,
  refundPercent: 50,
};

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
  render(<BookingPolicyForm />);
  const refund = await screen.findByRole('spinbutton', { name: 'Tỉ lệ hoàn tiền (%)' });
  fireEvent.change(refund, { target: { value: '101' } });
  expect(refund.validity.rangeOverflow).toBe(true);
  fireEvent.change(refund, { target: { value: '100' } });
  expect(refund.checkValidity()).toBe(true);
});

it('submits numeric values and displays a server rejection', async () => {
  request.mockRejectedValueOnce(new Error('Không thể cập nhật chính sách.'));
  render(<BookingPolicyForm />);
  const refund = await screen.findByRole('spinbutton', { name: 'Tỉ lệ hoàn tiền (%)' });
  fireEvent.change(refund, { target: { value: '75' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu chính sách hủy vé' }));
  expect((await screen.findByRole('alert')).textContent).toBe('Không thể cập nhật chính sách.');
  expect(request).toHaveBeenLastCalledWith('/admin/booking-policy', {
    method: 'PUT',
    body: JSON.stringify({ ...policy, refundPercent: 75 }),
  });
  expect(refund.value).toBe('75');
});
