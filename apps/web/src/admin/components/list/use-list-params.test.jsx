// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';
import { useListParams } from './use-list-params';

afterEach(cleanup);

function renderParams(path) {
  return renderHook(() => ({ ...useListParams(), navigate: useNavigate() }), {
    wrapper: ({ children }) => <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>,
  });
}

it('restores search, filters and page from a link and with Back and Forward', () => {
  const { result } = renderParams('/admin/movies?q=phim&genre=drama&page=3');
  expect(result.current).toMatchObject({ search: 'phim', page: 3 });
  expect(result.current.params.get('genre')).toBe('drama');

  act(() => result.current.update({ genre: 'comedy' }));
  expect(result.current.page).toBe(1);
  expect(result.current.params.get('genre')).toBe('comedy');

  act(() => result.current.navigate(-1));
  expect(result.current.page).toBe(3);
  expect(result.current.params.get('genre')).toBe('drama');

  act(() => result.current.navigate(1));
  expect(result.current.page).toBe(1);
  expect(result.current.params.get('genre')).toBe('comedy');
});

it('replaces the current URL while typing and resets the page without dropping filters', () => {
  const { result } = renderParams('/admin/concessions/combos?role=manager&page=2');
  act(() => result.current.setPage(3));
  act(() => result.current.setSearch('Bắp & nước'));
  expect(result.current).toMatchObject({ search: 'Bắp & nước', page: 1 });
  expect(result.current.params.get('role')).toBe('manager');

  act(() => result.current.navigate(-1));
  expect(result.current).toMatchObject({ search: '', page: 2 });
});

it.each(['0', '-1', '1.5', '1000001'])('normalizes an invalid page %s', (page) => {
  const { result } = renderParams('/admin/branches?page=' + page);
  expect(result.current.page).toBe(1);
});
