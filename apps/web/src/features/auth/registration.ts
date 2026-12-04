import { ApiError, apiClient, type ApiResponse } from '../../services/apiClient';

export interface RegistrationInput {
  email: string;
  password: string;
  fullName?: string;
  phoneNumber?: string;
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
  const response = await apiClient<ApiResponse<{ email: string }>>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: input.email.trim().toLowerCase(),
      password: input.password,
      fullName: input.fullName?.trim() || undefined,
      phoneNumber: input.phoneNumber?.trim() || undefined,
    }),
  });
  return response.data.email;
}

export async function verifyEmail(token: string) {
  await apiClient<ApiResponse<{ emailVerified: true }>>('/auth/verify-email', {
    method: 'POST',
    referrerPolicy: 'no-referrer',
    body: JSON.stringify({ token }),
  });
}

export async function resendVerification(email: string) {
  await apiClient<ApiResponse<null>>('/auth/resend-verification', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
}

export function verificationRequestError(error: unknown) {
  if (!(error instanceof ApiError)) return undefined;
  if (error.status === 429) return 'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.';
  if (error.status === 422) return 'Vui lòng kiểm tra thông tin đã nhập.';
}
