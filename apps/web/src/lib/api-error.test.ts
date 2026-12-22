import { expect, it } from 'vitest';
import { ApiError } from '@/services/apiClient';
import { apiErrorMessage, FormInputError } from './api-error';

const fallback = 'Không thể lưu thay đổi.';

it('prioritizes a known code over the HTTP status', () => {
  expect(apiErrorMessage(new ApiError(422, 'INVALID_POSTER', 'Raw error'), fallback)).toContain(
    'JPEG, PNG hoặc WebP',
  );
});

it('uses localized status or action messages for unknown errors', () => {
  expect(apiErrorMessage(new ApiError(403, 'NEW_CODE', 'Forbidden'), fallback)).toBe(
    'Bạn không có quyền thực hiện thao tác này.',
  );
  expect(apiErrorMessage(new ApiError(400, 'NEW_CODE', 'Bad request'), fallback)).toBe(fallback);
  expect(apiErrorMessage(new TypeError('Failed to fetch'), fallback)).toBe(fallback);
  expect(apiErrorMessage(new FormInputError('Kiểm tra ngày khởi chiếu.'), fallback)).toBe(
    'Kiểm tra ngày khởi chiếu.',
  );
});
