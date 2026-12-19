import * as React from 'react';
import { cva } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary-700 active:bg-primary-800',
        primary: 'bg-primary text-primary-foreground hover:bg-primary-700 active:bg-primary-800',
        destructive: 'bg-error text-white hover:brightness-90 active:brightness-95',
        danger: 'bg-error text-white hover:brightness-90 active:brightness-95',
        outline:
          'border border-input bg-card hover:bg-accent hover:text-accent-foreground active:bg-primary-100',
        secondary:
          'border border-neutral-200 bg-white text-neutral-800 shadow-sm hover:bg-neutral-50 active:bg-neutral-100',
        ghost:
          'bg-transparent text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 active:bg-neutral-200',
        subtle: 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200 active:bg-neutral-300',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-(--control-height) px-4',
        md: 'h-(--control-height) px-4',
        xs: 'h-11 px-3 md:h-8',
        sm: 'h-11 px-3 md:h-8',
        lg: 'h-12 px-6',
        icon: 'size-(--control-height)',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

function Button({
  className = '',
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}) {
  const Comp = asChild ? Slot.Root : 'button';
  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
