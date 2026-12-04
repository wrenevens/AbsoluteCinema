import { Switch as SwitchPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

/** shadcn/ui Switch primitive with the portal's existing controlled API. */
function Switch({ checked, onCheckedChange, label, className, size = 'default', ...props }) {
  return (
    <SwitchPrimitive.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      aria-label={label}
      data-slot="switch"
      data-size={size}
      className={cn(
        'peer inline-flex shrink-0 items-center rounded-full border border-transparent shadow-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary-600 data-[state=unchecked]:bg-neutral-300',
        size === 'sm' ? 'h-3.5 w-6' : 'h-6 w-11',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          'pointer-events-none block rounded-full bg-white shadow-sm transition-transform',
          size === 'sm'
            ? 'size-3 data-[state=checked]:translate-x-2.5'
            : 'size-5 data-[state=checked]:translate-x-5',
          'data-[state=unchecked]:translate-x-0.5',
        )}
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
