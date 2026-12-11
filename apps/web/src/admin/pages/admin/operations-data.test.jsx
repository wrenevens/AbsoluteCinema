// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { formatBookingSeats, formatOperationTime, useOperationsFilters } from './operations-data';

const { auth } = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock('@/admin/app/auth-context', () => ({ useAuth: auth }));
vi.mock('@/admin/api/catalog-context', () => ({
  useAdminCatalog: () => ({ branches: [{ id: 'central' }, { id: 'riverside' }] }),
}));

afterEach(cleanup);

function renderFilters(role, search, branchId) {
  auth.mockReturnValue({ role, branchId });
  return renderHook(() => useOperationsFilters(), {
    wrapper: ({ children }) => (
      <MemoryRouter initialEntries={['/admin/bookings' + search]}>{children}</MemoryRouter>
    ),
  });
}

it('allows an admin to filter by a known cinema', () => {
  const { result } = renderFilters('admin', '?cinema=riverside');
  expect(result.current).toMatchObject({ cinema: 'riverside', cinemaLocked: false, page: 1 });
});

it.each(['', '?cinema=unknown'])('uses all cinemas for an admin with query %j', (search) => {
  const { result } = renderFilters('admin', search);
  expect(result.current.cinema).toBe('');
});

it.each(['manager', 'staff'])('keeps %s scoped to their assigned cinema', (role) => {
  const { result } = renderFilters(role, '?cinema=riverside', 'central');
  expect(result.current).toMatchObject({ cinema: 'central', cinemaLocked: true });
});

it.each(['0', '-1', '1.5', '1000001', 'NaN'])('normalizes invalid page %s to 1', (page) => {
  const { result } = renderFilters('admin', '?page=' + page);
  expect(result.current.page).toBe(1);
});

it('preserves filters when paging and resets the page when applying a filter', () => {
  const { result } = renderFilters('admin', '?cinema=central&status=paid&page=3');
  act(() => result.current.setPage(4));
  expect(result.current.page).toBe(4);
  expect(result.current.params.get('status')).toBe('paid');
  act(() => result.current.update({ status: 'checked_in' }));
  expect(result.current.params.has('page')).toBe(false);
  expect(result.current.params.get('status')).toBe('checked_in');
  expect(result.current.cinema).toBe('central');
});

it('formats booked seats and uses a dash for missing operational data', () => {
  expect(
    formatBookingSeats([
      { rowNo: 1, colNo: 2 },
      { rowNo: 2, colNo: 1 },
    ]),
  ).toBe('A2, B1');
  expect(formatBookingSeats([])).toBe('—');
  expect(formatOperationTime(null)).toBe('—');
});
