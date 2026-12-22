import { apiErrorMessage } from '@/lib/api-error';
import { useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { Button } from '@/admin/components/ui/button';
import { cn } from '@/admin/lib/utils';

export function FormDialog({ trigger, title, wide, onSave, children }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (saving || !event.currentTarget.reportValidity()) return;

    setSaving(true);
    setError('');
    try {
      await onSave(event.currentTarget);
      setOpen(false);
    } catch (error) {
      setError(apiErrorMessage(error, 'Không thể lưu thay đổi.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen, event) => {
        if (saving) {
          event.cancel();
          return;
        }
        if (nextOpen) setError('');
        setOpen(nextOpen);
      }}
    >
      <Dialog.Trigger data-slot="dialog-trigger" render={trigger} />
      <Dialog.Portal>
        <Dialog.Backdrop
          data-slot="dialog-overlay"
          className="fixed inset-0 z-[60] bg-neutral-900/40"
        />
        <Dialog.Popup
          data-slot="dialog-content"
          className={cn(
            'fixed top-1/2 left-1/2 z-[60] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-2xl border bg-card text-foreground shadow-lg',
            wide && 'max-w-3xl',
          )}
        >
          <form className="flex max-h-[calc(100dvh-2rem)] flex-col" onSubmit={submit} noValidate>
            <div data-slot="dialog-header" className="shrink-0 px-6 py-5 pr-16">
              <Dialog.Title data-slot="dialog-title" className="text-xl font-semibold">
                {title}
              </Dialog.Title>
            </div>
            <div className="min-h-0 overflow-y-auto px-6 py-2">
              <div className="grid gap-4 sm:grid-cols-2">{children}</div>
            </div>
            {error && (
              <p role="alert" className="px-6 py-2 text-sm text-error">
                {error}
              </p>
            )}
            <div
              data-slot="dialog-footer"
              className="flex shrink-0 flex-wrap justify-end gap-2 border-t px-6 py-4"
            >
              <Dialog.Close render={<Button variant="outline" />} disabled={saving}>
                Hủy
              </Dialog.Close>
              <Button type="submit" disabled={saving}>
                {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
              </Button>
            </div>
            <Dialog.Close
              data-slot="dialog-close"
              render={<Button variant="ghost" size="icon" className="absolute top-3 right-3" />}
              disabled={saving}
              aria-label="Đóng"
            >
              <X aria-hidden="true" />
            </Dialog.Close>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
