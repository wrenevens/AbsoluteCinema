import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

export function useListParams() {
  const [params, setParams] = useSearchParams();
  const requestedPage = Number(params.get('page'));
  const page =
    Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= 1_000_000
      ? requestedPage
      : 1;

  const update = useCallback(
    (values, { replace = false, resetPage = true } = {}) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (resetPage) next.delete('page');
          for (const [name, value] of Object.entries(values)) {
            if (value == null || value === '') next.delete(name);
            else next.set(name, value);
          }
          return next;
        },
        // Commit interactive URL changes before the next control reads the search parameters.
        { replace, flushSync: resetPage || !replace },
      );
    },
    [setParams],
  );

  const setPage = useCallback(
    (value, { replace = false } = {}) =>
      update({ page: value > 1 ? value : null }, { replace, resetPage: false }),
    [update],
  );

  return {
    params,
    page,
    search: params.get('q') ?? '',
    update,
    setPage,
    setSearch: (value) => update({ q: value }, { replace: true }),
  };
}
