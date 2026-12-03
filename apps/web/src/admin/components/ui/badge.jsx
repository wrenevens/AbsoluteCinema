import { cn } from '@/admin/lib/utils';

const variants = {
  neutral: 'bg-neutral-100 text-neutral-600 border-neutral-200',
  primary: 'bg-primary-50 text-primary-700 border-primary-100',
  success: 'bg-success-bg text-success border-green-200',
  warning: 'bg-warning-bg text-warning border-amber-200',
  error: 'bg-error-bg text-error border-red-200',
};

export function Badge({ variant = 'neutral', className, children, ...props }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1 rounded-md border px-2 text-xs font-medium whitespace-nowrap',
        variants[variant],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}
