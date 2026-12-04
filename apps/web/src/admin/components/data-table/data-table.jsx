import { Card } from '@/admin/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/admin/components/ui/table';
import { cn } from '@/admin/lib/utils';

export function DataTable({
  columns,
  rows,
  rowKey = (row) => row.id ?? row.code ?? row.name ?? row.label,
  emptyMessage = 'Không có dữ liệu để hiển thị.',
  onRowClick,
  className,
}) {
  if (rows.length === 0) {
    return (
      <Card className={cn('p-6 text-center text-sm text-neutral-500', className)}>
        {emptyMessage}
      </Card>
    );
  }

  return (
    <Card className={cn('overflow-x-auto', className)}>
      <Table className="min-w-[720px] text-left">
        <TableHeader className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-500">
          <TableRow>
            {columns.map((column) => (
              <TableHead
                key={column.key}
                scope="col"
                className={cn(
                  'px-4 py-3 whitespace-nowrap',
                  column.align === 'right' && 'text-right',
                  column.align === 'center' && 'text-center',
                  column.headerClassName,
                )}
              >
                {column.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y divide-neutral-200">
          {rows.map((row) => (
            <TableRow
              key={rowKey(row)}
              tabIndex={onRowClick ? 0 : undefined}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              onKeyDown={
                onRowClick
                  ? (event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onRowClick(row);
                      }
                    }
                  : undefined
              }
              className={cn(
                'transition-colors duration-150 hover:bg-neutral-50',
                onRowClick && 'cursor-pointer',
              )}
            >
              {columns.map((column) => (
                <TableCell
                  key={column.key}
                  className={cn(
                    'px-4 py-3 align-middle',
                    column.align === 'right' && 'text-right',
                    column.align === 'center' && 'text-center',
                    column.cellClassName,
                  )}
                >
                  {column.cell ? column.cell(row) : row[column.key]}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}
