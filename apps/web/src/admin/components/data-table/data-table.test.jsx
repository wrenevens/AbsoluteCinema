// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DataTable } from './data-table';

afterEach(cleanup);

const columns = [
  { key: 'name', header: 'Phim' },
  { key: 'tickets', header: 'Vé', cell: ({ tickets }) => `${tickets} vé` },
];
const rows = [{ id: 'film', name: 'Phim mẫu', tickets: 2 }];

it('renders column headings and custom cells', () => {
  render(<DataTable columns={columns} rows={rows} />);
  expect(screen.getByRole('columnheader', { name: 'Phim' }).scope).toBe('col');
  const row = screen.getByRole('row', { name: 'Phim mẫu 2 vé' });
  expect(within(row).getByRole('cell', { name: '2 vé' })).toBeTruthy();
});

it('renders the empty message when there are no rows', () => {
  render(<DataTable columns={columns} rows={[]} emptyMessage="Chưa có suất chiếu." />);
  expect(screen.getByText('Chưa có suất chiếu.')).toBeTruthy();
  expect(screen.queryByRole('table')).toBeNull();
});

it('renders movie names as text', () => {
  const name = '<script>window.test = true</script>';
  const { container } = render(<DataTable columns={columns} rows={[{ ...rows[0], name }]} />);
  expect(screen.getByRole('cell', { name })).toBeTruthy();
  expect(container.querySelector('script')).toBeNull();
});

it.each(['Enter', ' '])('activates the focused row with %j', (key) => {
  const onRowClick = vi.fn();
  render(<DataTable columns={columns} rows={rows} onRowClick={onRowClick} />);
  const row = screen.getByRole('row', { name: 'Phim mẫu 2 vé' });
  expect(row.tabIndex).toBe(0);
  fireEvent.keyDown(row, { key });
  expect(onRowClick).toHaveBeenCalledExactlyOnceWith(rows[0]);
});
