import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/admin/lib/utils';

export function Dialog({ open, onOpenChange, title, description, children, className }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="dialog-title"
      aria-describedby={description ? 'dialog-description' : undefined}
      onClose={() => onOpenChange(false)}
      onClick={(event) => {
        if (event.target === dialogRef.current) onOpenChange(false);
      }}
      className={cn(
        'w-[calc(100%-32px)] max-w-[520px] rounded-2xl border border-neutral-200 bg-white p-0 text-neutral-900 shadow-lg',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4 border-b border-neutral-200 p-6">
        <div className="space-y-1">
          <h2 id="dialog-title" className="text-xl font-semibold tracking-tight">
            {title}
          </h2>
          {description ? (
            <p id="dialog-description" className="text-sm text-neutral-500">
              {description}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          aria-label="Đóng hộp thoại"
          onClick={() => onOpenChange(false)}
          className="rounded-lg p-1 text-neutral-400 transition-colors duration-150 hover:bg-neutral-100 hover:text-neutral-700"
        >
          <X size={20} strokeWidth={2} />
        </button>
      </div>
      <div className="p-6">{children}</div>
    </dialog>
  );
}
