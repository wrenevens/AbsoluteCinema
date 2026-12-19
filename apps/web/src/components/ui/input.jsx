import * as React from 'react';
import { cn } from 'cn';

function Input({ className, type, ...props }) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'h-(--control-height) w-full min-w-0 rounded-lg border border-input bg-card px-3 text-base transition-colors selection:bg-primary selection:text-primary-foreground file:inline-flex file:h-8 file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground hover:border-neutral-600 focus-visible:border-ring disabled:border-neutral-300 disabled:bg-secondary aria-invalid:border-destructive md:text-sm',
        className,
      )}
      {...props}
    />
  );
}

// Native select remains a small project-specific wrapper because it integrates
// directly with react-hook-form's register API. The Radix/shadcn Select
// primitive is available separately at ./select for richer combobox screens.
function Select({ className, children, ...props }) {
  return (
    <select
      data-slot="native-select"
      className={cn(
        'h-(--control-height) w-full min-w-0 rounded-lg border border-input bg-card px-3 text-base text-foreground transition-colors hover:border-neutral-600 focus-visible:border-ring disabled:border-neutral-300 disabled:bg-secondary aria-invalid:border-destructive md:text-sm',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export { Input, Select };
