import { cn } from '@/admin/lib/utils';

export function Switch({ checked, onCheckedChange, label, className, ...props }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onCheckedChange?.(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-transparent transition-colors duration-150',
        checked ? 'bg-primary-600' : 'bg-neutral-300',
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          'size-5 rounded-full bg-white shadow-sm transition-transform duration-150',
          checked ? 'translate-x-5' : 'translate-x-0.5',
        )}
      />
    </button>
  );
}
