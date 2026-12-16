import { useEffect, useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { Button } from '@/admin/components/ui/button';
import { FormField } from './form-field';

export const MAX_POSTER_BYTES = 5 * 1024 * 1024;
export const POSTER_SIZE_ERROR = 'Ảnh poster phải có dung lượng tối đa 5 MB.';

export function PosterFilePicker({ id, name, label, disabled }) {
  const input = useRef(null);
  const trigger = useRef(null);
  const [selection, setSelection] = useState(null);
  const [failedPreview, setFailedPreview] = useState(null);
  const previewUrl = selection?.url;

  useEffect(() => {
    if (previewUrl) return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function selectFile(event) {
    const file = event.currentTarget.files[0];
    if (!file) {
      setSelection(null);
      return;
    }
    const tooLarge = file.size > MAX_POSTER_BYTES;
    setSelection({ file, tooLarge, url: tooLarge ? null : URL.createObjectURL(file) });
  }

  function clearFile() {
    input.current.value = '';
    setSelection(null);
    trigger.current.focus();
  }

  return (
    <div className="rounded-lg border border-dashed border-input bg-muted/30 p-3">
      <input
        ref={input}
        type="file"
        name={name}
        accept="image/jpeg,image/png,image/webp"
        aria-label="Tệp ảnh poster"
        onChange={selectFile}
        disabled={disabled}
        hidden
      />
      <div className="flex items-start gap-3">
        <div className="grid aspect-2/3 w-12 shrink-0 place-items-center overflow-hidden rounded-md bg-muted text-muted-foreground">
          {previewUrl && previewUrl !== failedPreview ? (
            <img
              src={previewUrl}
              alt="Xem trước ảnh poster đã chọn"
              className="h-full w-full object-contain"
              onError={() => setFailedPreview(previewUrl)}
            />
          ) : (
            <ImagePlus className="size-5" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <FormField
            label={label}
            htmlFor={id}
            hint="JPG, PNG hoặc WebP · Tối đa 5 MB"
            error={selection?.tooLarge ? POSTER_SIZE_ERROR : undefined}
          >
            <Button
              ref={trigger}
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              aria-label={selection ? 'Thay ảnh poster' : 'Chọn ảnh poster'}
              onClick={() => input.current.click()}
            >
              {selection ? 'Thay ảnh' : 'Chọn ảnh'}
            </Button>
          </FormField>
          {selection && (
            <div className="flex flex-wrap items-center gap-x-2">
              <p className="min-w-0 break-all text-xs text-muted-foreground" aria-live="polite">
                {selection.file.name}
              </p>
              <Button
                type="button"
                size="xs"
                variant="ghost"
                disabled={disabled}
                onClick={clearFile}
              >
                Bỏ chọn
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
