import { phonePattern } from '@/lib/phone';
import { customerAuthApi, type RegistrationInput } from '../../customer/api/auth';
import { ApiError } from '../../services/apiClient';

export const accountPhoneHint = 'Nhập từ 9 đến 15 chữ số, ví dụ 0912 345 678 hoặc +84 912 345 678.';
const accountPhonePattern = new RegExp(`^${phonePattern}$`);

export function accountPhoneDigits(value: string): string | null {
  const phone = value.trim();
  if (!phone) return '';
  return accountPhonePattern.test(phone) ? phone.replace(/\D/g, '') : null;
}

export function passwordIssue(password: string) {
  if (password.length < 8) return 'Mật khẩu phải có ít nhất 8 ký tự.';
  if (new TextEncoder().encode(password).length > 72) return 'Mật khẩu tối đa 72 byte.';
  if (!/\p{L}/u.test(password) || !/\p{N}/u.test(password)) {
    return 'Mật khẩu phải có ít nhất một chữ cái và một chữ số.';
  }
}

export const verificationTokenPattern = /^[A-Za-z0-9_-]{43}$/;

export async function registerAccount(input: RegistrationInput) {
  const { email } = await customerAuthApi.register({
    email: input.email.trim().toLowerCase(),
    password: input.password,
    fullName: input.fullName?.trim() || undefined,
    phoneNumber: input.phoneNumber?.trim() || undefined,
  });
  return email;
}

export const verifyEmail = customerAuthApi.verifyEmail;

export function resendVerification(email: string) {
  return customerAuthApi.resendVerification(email.trim().toLowerCase());
}

export function verificationRequestError(error: unknown) {
  if (!(error instanceof ApiError)) return undefined;
  if (error.status === 429) return 'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.';
  if (error.status === 422) return 'Vui lòng kiểm tra thông tin đã nhập.';
}
