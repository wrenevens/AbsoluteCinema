import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setError('');
    setPending(true);

    try {
      const profile = await signIn(String(form.get('email')), String(form.get('password')));
      client.setQueryData(profileQuery.queryKey, profile);
      void navigate('/account', { replace: true });
    } catch (err) {
      setError(loginError(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="catalog-page account-page" aria-labelledby="login-title">
      <Link className="cinema-back" to="/">
        ‹ Trang chủ
      </Link>
      <h1 className="cinema-title" id="login-title">
        Đăng nhập
      </h1>
      <form className="account-page__form" onSubmit={(event) => void submit(event)}>
        <label>
          Email
          <input name="email" type="email" autoComplete="username" maxLength={254} required />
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
        <button className="cinema-control cinema-control--primary" type="submit" disabled={pending}>
          {pending ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </button>
      </form>
    </section>
  );
}
