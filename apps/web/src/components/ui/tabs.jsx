import { Tabs as TabsPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

/** Portal-friendly wrapper around the shadcn/ui Radix Tabs primitives. */
function Tabs({ tabs, value, onChange, className, children }) {
  if (tabs) {
    return (
      <TabsPrimitive.Root
        value={value}
        onValueChange={onChange}
        className={cn('flex flex-col', className)}
      >
        <TabsPrimitive.List className="flex gap-1 overflow-x-auto border-b border-neutral-200">
          {tabs.map((tab) => (
            <TabsPrimitive.Trigger
              key={tab.id}
              value={tab.id}
              className="shrink-0 border-b-2 border-transparent px-3 py-2 text-sm font-medium text-neutral-500 transition-colors data-[state=active]:border-primary-600 data-[state=active]:text-primary-700"
            >
              {tab.label}
            </TabsPrimitive.Trigger>
          ))}
        </TabsPrimitive.List>
      </TabsPrimitive.Root>
    );
  }
  return (
    <TabsPrimitive.Root className={cn('flex flex-col', className)}>{children}</TabsPrimitive.Root>
  );
}

const TabsList = ({ className, ...props }) => (
  <TabsPrimitive.List
    className={cn('inline-flex items-center gap-1 border-b border-neutral-200', className)}
    {...props}
  />
);
const TabsTrigger = ({ className, ...props }) => (
  <TabsPrimitive.Trigger
    className={cn(
      'border-b-2 border-transparent px-3 py-2 text-sm font-medium text-neutral-500 data-[state=active]:border-primary-600 data-[state=active]:text-primary-700',
      className,
    )}
    {...props}
  />
);
const TabsContent = ({ className, ...props }) => (
  <TabsPrimitive.Content className={cn('flex-1 outline-none', className)} {...props} />
);

export { Tabs, TabsList, TabsTrigger, TabsContent };
