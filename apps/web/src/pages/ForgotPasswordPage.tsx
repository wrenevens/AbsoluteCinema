import { useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AuthPage } from '../components/AuthPage';
import { customerAuthApi } from '../customer/api/auth';
import { verificationRequestError } from '../features/auth/registration';

export function ForgotPasswordPage() {
  const { state } = useLocation();
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const email = typeof state?.email === 'string' ? state.email : '';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setSent(false);
    setError('');
    try {
      await customerAuthApi.forgotPassword(String(form.get('email')).trim().toLowerCase());
      setSent(true);
    } catch (err) {
      setError(verificationRequestError(err) ?? 'Không thể gửi yêu cầu. Vui lòng thử lại.');
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthPage title="Quên mật khẩu">
      <form onSubmit={(event) => void submit(event)}>
        <label>
          Email
          <input
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={email}
            maxLength={254}
            required
            disabled={pending}
          />
        </label>
        <button className="cinema-control cinema-control--primary" type="submit" disabled={pending}>
          {pending ? 'Đang gửi…' : 'Gửi liên kết đặt lại mật khẩu'}
        </button>
        {error && <p role="alert">{error}</p>}
        <div role="status">
          {sent && <p>Nếu địa chỉ này đủ điều kiện, bạn sẽ nhận được email đặt lại mật khẩu.</p>}
        </div>
      </form>
      <Link className="auth-page__link" to="/login">
        Quay lại đăng nhập
      </Link>
    </AuthPage>
  );
}
