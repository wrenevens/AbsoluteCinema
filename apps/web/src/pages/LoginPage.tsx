import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthPage } from '../components/AuthPage';
import { profileQuery, signIn } from '../features/auth/session';
import { ApiError } from '../services/apiClient';

function loginError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'INVALID_CREDENTIALS') return 'Email hoặc mật khẩu không đúng.';
    if (error.code === 'EMAIL_NOT_VERIFIED') return 'Hãy xác thực email trước khi đăng nhập.';
    if (error.code === 'ACCOUNT_LOCKED') return 'Tài khoản đã bị khóa.';
    if (error.status === 429) return 'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.';
    if (error.status === 422) return 'Vui lòng kiểm tra email và mật khẩu.';
  }
  return 'Không thể đăng nhập. Vui lòng thử lại.';
}

export function LoginPage() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { state } = useLocation();
  const initialEmail = typeof state?.email === 'string' ? state.email : '';
  const returnTo =
    typeof state?.returnTo === 'string' &&
    /^\/(?:chat|lookup|account\/bookings|booking\/result\?bookingId=[a-f0-9-]{36})$/i.test(
      state.returnTo,
    )
      ? state.returnTo
      : '/account';
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [unverifiedEmail, setUnverifiedEmail] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email')).trim().toLowerCase();
    setError('');
    setUnverifiedEmail('');
    setPending(true);

    try {
      const profile = await signIn(email, String(form.get('password')));
      client.setQueryData(profileQuery.queryKey, profile);
      void navigate(profile.role === 'customer' ? returnTo : '/admin', { replace: true });
    } catch (err) {
      setError(loginError(err));
      if (err instanceof ApiError && err.code === 'EMAIL_NOT_VERIFIED') {
        setUnverifiedEmail(email);
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthPage title="Đăng nhập">
      {state?.passwordUpdated === true && (
        <p className="auth-page__notice" role="status">
          Mật khẩu đã được cập nhật. Hãy đăng nhập bằng mật khẩu mới.
        </p>
      )}
      <form className="account-page__form" onSubmit={(event) => void submit(event)}>
        <label>
          Email
          <input
            name="email"
            type="email"
            autoComplete="username"
            defaultValue={initialEmail}
            maxLength={254}
            required
          />
        </label>
        <label>
          Mật khẩu
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            maxLength={1024}
            required
          />
        </label>
        {error && <p role="alert">{error}</p>}
        {unverifiedEmail && (
          <Link className="auth-page__link" to="/verify-email" state={{ email: unverifiedEmail }}>
            Gửi lại email xác thực
          </Link>
        )}
        <button className="cinema-control cinema-control--primary" type="submit" disabled={pending}>
          {pending ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </button>
      </form>
      <Link className="auth-page__link" to="/forgot-password" state={{ email: initialEmail }}>
        Quên mật khẩu?
      </Link>
      <p>
        Chưa có tài khoản?{' '}
        <Link className="auth-page__link" to="/register">
          Đăng ký
        </Link>
      </p>
    </AuthPage>
  );
}
