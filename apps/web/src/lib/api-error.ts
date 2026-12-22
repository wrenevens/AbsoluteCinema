import { ApiError } from '@/services/apiClient';

export class FormInputError extends Error {}

const codeMessages = new Map([
  ['INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng.'],
  ['EMAIL_NOT_VERIFIED', 'Hãy xác thực email trước khi đăng nhập.'],
  ['ACCOUNT_LOCKED', 'Tài khoản đã bị khóa.'],
  ['DUPLICATE_RESOURCE', 'Thông tin này đã tồn tại.'],
  ['RESOURCE_NOT_FOUND', 'Không tìm thấy dữ liệu yêu cầu.'],
  ['VALIDATION_ERROR', 'Vui lòng kiểm tra thông tin đã nhập.'],
  ['BOOKING_NOT_CANCELLABLE', 'Không thể hủy đơn đặt vé này.'],
  ['SHOWTIME_HAS_ACTIVE_BOOKINGS', 'Suất chiếu còn đơn đặt vé đang hoạt động.'],
  ['INVALID_API_RESPONSE', 'Phản hồi từ máy chủ không đúng định dạng.'],
  ['INVALID_POSTER', 'Ảnh áp phích phải là ảnh JPEG, PNG hoặc WebP hợp lệ.'],
  ['INVALID_IMAGE', 'Ảnh phải là ảnh JPEG, PNG hoặc WebP hợp lệ.'],
  ['POSTER_TOO_LARGE', 'Ảnh áp phích phải có dung lượng tối đa 5 MB.'],
  ['IMAGE_TOO_LARGE', 'Ảnh phải có dung lượng tối đa 5 MB.'],
  ['POSTER_UPLOAD_UNAVAILABLE', 'Dịch vụ tải ảnh đang gián đoạn. Vui lòng thử lại sau.'],
  ['IMAGE_UPLOAD_UNAVAILABLE', 'Dịch vụ tải ảnh đang gián đoạn. Vui lòng thử lại sau.'],
  ['POSTER_UPLOAD_FAILED', 'Không thể tải ảnh áp phích lên. Vui lòng thử lại.'],
  ['IMAGE_UPLOAD_FAILED', 'Không thể tải ảnh lên. Vui lòng thử lại.'],
]);

const statusMessages = new Map([
  [401, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'],
  [403, 'Bạn không có quyền thực hiện thao tác này.'],
  [404, 'Không tìm thấy dữ liệu yêu cầu.'],
  [409, 'Dữ liệu không còn phù hợp với thao tác này. Vui lòng tải lại trang.'],
  [413, 'Dữ liệu gửi đi vượt quá dung lượng cho phép.'],
  [422, 'Vui lòng kiểm tra thông tin đã nhập.'],
  [429, 'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.'],
  [500, 'Máy chủ gặp lỗi. Vui lòng thử lại sau.'],
  [503, 'Dịch vụ tạm thời gián đoạn. Vui lòng thử lại sau.'],
]);

export function apiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof FormInputError) return error.message;
  if (!(error instanceof ApiError)) return fallback;
  return codeMessages.get(error.code ?? '') ?? statusMessages.get(error.status) ?? fallback;
}
