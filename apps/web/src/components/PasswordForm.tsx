import { useId, useState, type FormEvent } from 'react';
import { passwordIssue, verificationRequestError } from '../features/auth/registration';
import { ApiError } from '../services/apiClient';

function requestError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'INVALID_TOKEN') return 'Liên kết đã hết hạn hoặc đã được sử dụng.';
    if (error.code === 'INVALID_CREDENTIALS') return 'Mật khẩu hiện tại không đúng.';
  }
  return verificationRequestError(error) ?? 'Không thể cập nhật mật khẩu. Vui lòng thử lại.';
}

export function PasswordForm({
  change = false,
  onSave,
}: {
  change?: boolean;
  onSave: (newPassword: string, currentPassword: string) => Promise<void>;
}) {
  const hintId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const form = new FormData(event.currentTarget);
    const currentPassword = String(form.get('currentPassword') ?? '');
    const newPassword = String(form.get('newPassword'));
    const invalid = passwordIssue(newPassword);
    if (invalid || newPassword !== form.get('confirmPassword') || newPassword === currentPassword) {
      setError(
        invalid ??
          (newPassword === currentPassword
            ? 'Mật khẩu mới phải khác mật khẩu hiện tại.'
            : 'Mật khẩu xác nhận không khớp.'),
      );
      return;
    }

    setError('');
    setPending(true);
    try {
      await onSave(newPassword, currentPassword);
    } catch (err) {
      setError(requestError(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)}>
      <fieldset className="auth-form__fields" disabled={pending}>
        {change && (
          <label>
            Mật khẩu hiện tại
            <input
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              maxLength={1024}
              required
            />
          </label>
        )}
        <label>
          Mật khẩu mới
          <input
            name="newPassword"
            type="password"
            autoComplete="new-password"
            aria-describedby={hintId}
            required
          />
          <span className="auth-form__hint" id={hintId}>
            Ít nhất 8 ký tự, có cả chữ và số.
          </span>
        </label>
        <label>
          Xác nhận mật khẩu mới
          <input name="confirmPassword" type="password" autoComplete="new-password" required />
        </label>
        <button className="cinema-control cinema-control--primary" type="submit">
          {pending ? 'Đang lưu…' : change ? 'Đổi mật khẩu' : 'Đặt lại mật khẩu'}
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
