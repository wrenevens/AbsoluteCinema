import { FormInputError } from '@/lib/api-error';
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_SIZE_ERROR = 'Ảnh phải có dung lượng tối đa 5 MB.';

export function imageWriteBody(
  values: object,
  file: File | undefined,
  bodyField: 'movie' | 'combo',
  fileField: 'poster' | 'image',
): string | FormData {
  const json = JSON.stringify(values);
  if (!file) return json;
  if (file.size > MAX_IMAGE_BYTES) throw new FormInputError(IMAGE_SIZE_ERROR);

  const body = new FormData();
  body.set(bodyField, json);
  body.set(fileField, file);
  return body;
}
