import { apiErrorMessage } from '@/lib/api-error';
import { createContext, useContext, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { useAuth } from '@/admin/app/auth-context';
import { Button } from '@/admin/components/ui/button';
import { catalogQueries } from './catalog-queries';

const CatalogContext = createContext(null);
const empty = [];

export function CatalogBoundary({ resources, children }) {
  const { branchId } = useAuth();
  const [ready, setReady] = useState(false);
  const collections = resources.filter((name) => name !== 'rooms');
  const queries = useQueries({
    queries: collections.map((name) => catalogQueries[name](branchId)),
  });
  const data = Object.fromEntries(collections.map((name, index) => [name, queries[index].data]));
  const branches = data.branches ?? empty;
  const roomQueries = useQueries({
    queries: resources.includes('rooms') ? branches.map(({ id }) => catalogQueries.rooms(id)) : [],
  });
  const required = [...queries, ...roomQueries];
  const failed = required.filter((query) => query.isError && !query.data);
  const pending = required.some((query) => query.isPending);

  const loadError = failed.length > 0 && (
    <div role="alert" className="flex flex-wrap items-center gap-3 p-6">
      <p>
        {apiErrorMessage(failed[0].error, 'Không thể tải dữ liệu trang này. Vui lòng thử lại.')}
      </p>
      <Button
        type="button"
        variant="secondary"
        onClick={() => failed.forEach((query) => query.refetch())}
      >
        Thử lại
      </Button>
    </div>
  );

  if (!ready && loadError) return loadError;
  if (!ready && pending) {
    return (
      <p role="status" className="p-6">
        Đang tải dữ liệu quản trị…
      </p>
    );
  }

  if (!ready) setReady(true);

  return (
    <CatalogSnapshot branches={branches} roomQueries={roomQueries} data={data}>
      {loadError}
      {children}
    </CatalogSnapshot>
  );
}

function CatalogSnapshot({ branches, roomQueries, data, children }) {
  const { genres = empty, movies = empty, pricingRules = empty } = data;
  const roomLists = roomQueries.map((query) => query.data ?? empty);
  const rooms = roomLists.flatMap((list, index) =>
    list.map((room) => ({ ...room, branch: branches[index].name })),
  );
  const genreNames = new Map(genres.map(({ id, name }) => [id, name]));
  const movieCounts = new Map();
  for (const movie of movies) {
    for (const id of movie.genreIds) movieCounts.set(id, (movieCounts.get(id) ?? 0) + 1);
  }
  const catalog = {
    branches: branches.map((branch, index) => ({
      ...branch,
      rooms: roomLists[index]?.length ?? 0,
    })),
    rooms,
    genres: genres.map((genre) => ({ ...genre, movieCount: movieCounts.get(genre.id) ?? 0 })),
    movies: movies.map((movie) => ({
      ...movie,
      genres: movie.genreIds.map((id) => genreNames.get(id) ?? id),
    })),
    pricingRules,
  };

  return <CatalogContext.Provider value={catalog}>{children}</CatalogContext.Provider>;
}

export function useAdminCatalog() {
  const catalog = useContext(CatalogContext);
  if (!catalog) throw new Error('useAdminCatalog requires CatalogBoundary');
  return catalog;
}
