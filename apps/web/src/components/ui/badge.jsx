import * as React from 'react';
import { cva } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex h-6 w-fit shrink-0 items-center justify-center gap-1 rounded-md border px-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground border-transparent',
        neutral: 'bg-neutral-100 text-neutral-600 border-neutral-200',
        primary: 'bg-primary-50 text-primary-700 border-primary-100',
        success: 'bg-success-bg text-success border-green-200',
        warning: 'bg-warning-bg text-warning border-amber-200',
        error: 'bg-error-bg text-error border-red-200',
        outline: 'border-border text-foreground',
      },
    },
    defaultVariants: { variant: 'neutral' },
  },
);

function Badge({ className, variant = 'neutral', asChild = false, ...props }) {
  const Comp = asChild ? Slot.Root : 'span';
  return (
    <Comp data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
