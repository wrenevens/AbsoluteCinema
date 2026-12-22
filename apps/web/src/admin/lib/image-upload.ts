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
  if (file.size > MAX_IMAGE_BYTES) throw new Error(IMAGE_SIZE_ERROR);

  const body = new FormData();
  body.set(bodyField, json);
  body.set(fileField, file);
  return body;
}

const validationMessages: Record<string, string> = {
  INVALID_IMAGE: 'Vui lòng chọn ảnh JPG, PNG hoặc WebP hợp lệ.',
  IMAGE_TOO_LARGE: IMAGE_SIZE_ERROR,
  IMAGE_UPLOAD_FAILED: 'Không tải được ảnh. Vui lòng thử lại.',
  IMAGE_UPLOAD_UNAVAILABLE: 'Tính năng tải ảnh hiện chưa được cấu hình.',
};

export function imageUploadError(error: unknown): unknown {
  if (!(error instanceof Error && 'code' in error && typeof error.code === 'string')) return error;
  const message = validationMessages[error.code.replace('POSTER', 'IMAGE')];
  return message ? new Error(message, { cause: error }) : error;
}
