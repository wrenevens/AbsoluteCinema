import { useEffect, useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { IMAGE_SIZE_ERROR, MAX_IMAGE_BYTES } from '@/admin/lib/image-upload';
import { mediaUrl } from '@/services/apiClient';
import { Button } from '@/admin/components/ui/button';
import { FormField } from './form-field';

export function ImageFilePicker({ id, name, label, imageLabel, initialUrl, disabled, className }) {
  const input = useRef(null);
  const trigger = useRef(null);
  const [selection, setSelection] = useState(null);
  const [failedPreview, setFailedPreview] = useState(null);
  const selectedUrl = selection?.url;
  const savedUrl = mediaUrl(initialUrl);
  const previewUrl = selection ? selectedUrl : savedUrl;

  useEffect(() => {
    if (selectedUrl) return () => URL.revokeObjectURL(selectedUrl);
  }, [selectedUrl]);

  function selectFile(event) {
    const file = event.currentTarget.files[0];
    if (!file) {
      setSelection(null);
      return;
    }
    const tooLarge = file.size > MAX_IMAGE_BYTES;
    setSelection({ file, tooLarge, url: tooLarge ? null : URL.createObjectURL(file) });
  }

  function clearFile() {
    input.current.value = '';
    setSelection(null);
    trigger.current.focus();
  }

  return (
    <div className={className}>
      <div className="rounded-lg border border-dashed border-input bg-muted/30 p-3">
        <input
          ref={input}
          type="file"
          name={name}
          accept="image/jpeg,image/png,image/webp"
          aria-label={`Tệp ${imageLabel}`}
          onChange={selectFile}
          disabled={disabled}
          hidden
        />
        <div className="flex items-start gap-3">
          <div className="grid aspect-2/3 w-16 shrink-0 sm:w-20 place-items-center overflow-hidden rounded-md bg-muted text-muted-foreground">
            {previewUrl && previewUrl !== failedPreview ? (
              <img
                src={previewUrl}
                alt={selection ? `Xem trước ${imageLabel} đã chọn` : `${imageLabel} hiện tại`}
                referrerPolicy="no-referrer"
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
              error={selection?.tooLarge ? IMAGE_SIZE_ERROR : undefined}
            >
              <Button
                ref={trigger}
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                aria-label={`${selection || savedUrl ? 'Thay' : 'Chọn'} ${imageLabel}`}
                onClick={() => input.current.click()}
              >
                {selection || savedUrl ? 'Thay ảnh' : 'Chọn ảnh'}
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
    </div>
  );
}
