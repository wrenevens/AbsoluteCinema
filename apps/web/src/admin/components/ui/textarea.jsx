import { cn } from '@/admin/lib/utils';

export function Textarea({ className, rows = 4, ...props }) {
  return (
    <textarea
      rows={rows}
      className={cn(
        'w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm leading-5 text-neutral-900 shadow-sm placeholder:text-neutral-400 transition-colors duration-150 hover:border-neutral-300 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100 disabled:cursor-not-allowed disabled:bg-neutral-50',
        className,
      )}
      {...props}
    />
  );
}
