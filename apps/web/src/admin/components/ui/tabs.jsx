import { cn } from '@/admin/lib/utils';

export function Tabs({ tabs, value, onChange, className }) {
  return (
    <div
      role="tablist"
      aria-label="Danh mục nội dung"
      className={cn('flex gap-1 overflow-x-auto border-b border-neutral-200', className)}
    >
      {tabs.map((tab) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={cn(
              'shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition-colors duration-150',
              active
                ? 'border-primary-600 text-primary-700'
                : 'border-transparent text-neutral-500 hover:text-neutral-900',
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
