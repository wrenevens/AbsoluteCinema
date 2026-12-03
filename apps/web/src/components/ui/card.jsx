import * as React from 'react';
import { cn } from '@/lib/utils';

function Card({ className, ...props }) {
  return (
    <div
      data-slot="card"
      className={cn(
        'overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm transition-shadow duration-150 hover:shadow-md',
        className,
      )}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }) {
  return (
    <div data-slot="card-header" className={cn('flex flex-col gap-2 p-6', className)} {...props} />
  );
}
function CardTitle({ className, ...props }) {
  return (
    <div
      data-slot="card-title"
      className={cn('font-semibold leading-none', className)}
      {...props}
    />
  );
}
function CardDescription({ className, ...props }) {
  return (
    <div
      data-slot="card-description"
      className={cn('text-sm text-muted-foreground', className)}
      {...props}
    />
  );
}
function CardContent({ className, ...props }) {
  return <div data-slot="card-content" className={cn('px-6', className)} {...props} />;
}
function CardAction({ className, ...props }) {
  return <div data-slot="card-action" className={cn('ml-auto', className)} {...props} />;
}
function CardFooter({ className, ...props }) {
  return (
    <div
      data-slot="card-footer"
      className={cn('border-t border-neutral-200 bg-neutral-50 p-3', className)}
      {...props}
    />
  );
}

// Backwards-compatible composition aliases used by the admin templates.
const CardMedia = ({ className, ...props }) => (
  <div className={cn('relative', className)} {...props} />
);
const CardBody = ({ className, ...props }) => (
  <CardContent className={cn('p-4', className)} {...props} />
);

export {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardAction,
  CardFooter,
  CardMedia,
  CardBody,
};
