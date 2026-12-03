import { cn } from '@/admin/lib/utils';

export function Card({ className, ...props }) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm transition-shadow duration-150 hover:shadow-md',
        className,
      )}
      {...props}
    />
  );
}

export function CardMedia({ className, ...props }) {
  return <div className={cn('relative', className)} {...props} />;
}

export function CardBody({ className, ...props }) {
  return <div className={cn('p-4', className)} {...props} />;
}

export function CardFooter({ className, ...props }) {
  return (
    <div className={cn('border-t border-neutral-200 bg-neutral-50 p-3', className)} {...props} />
  );
}
