import { Button } from '@/admin/components/ui/button';

export function CoreData({ query, children }) {
  if (query.isError && !query.data) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 p-4">
        <p>Không tải được dữ liệu. {query.error.message}</p>
        <Button type="button" variant="secondary" onClick={() => query.refetch()}>
          Thử lại
        </Button>
      </div>
    );
  }
  if (query.isPending)
    return (
      <p role="status" className="p-4">
        Đang tải dữ liệu…
      </p>
    );
  return children(query.data);
}
