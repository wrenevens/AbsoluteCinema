import { useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { AuthPage } from '../components/AuthPage';
import { ResendVerificationForm } from '../components/ResendVerificationForm';
import {
  verificationRequestError,
  verificationTokenPattern,
  verifyEmail,
} from '../features/auth/registration';
import { ApiError } from '../services/apiClient';

const invalidLink = 'Liên kết xác thực không hợp lệ, đã hết hạn hoặc đã được sử dụng.';

function VerifyEmail({ token, email }: { token: string | null; email: string }) {
  const [pending, setPending] = useState(false);
  const [verified, setVerified] = useState(false);
  const [rejected, setRejected] = useState(false);
  const [error, setError] = useState('');
  const malformed = token !== null && !verificationTokenPattern.test(token);

  async function confirm() {
    if (!token || pending) return;
    setPending(true);
    setError('');
    try {
      await verifyEmail(token);
      setVerified(true);
    } catch (err) {
      if (err instanceof ApiError && (err.code === 'INVALID_TOKEN' || err.status === 422)) {
        setRejected(true);
      } else {
        setError(verificationRequestError(err) ?? 'Không thể xác thực email. Vui lòng thử lại.');
      }
    } finally {
      setPending(false);
    }
  }

  if (verified) {
    return (
      <>
        <p className="auth-page__notice" role="status">
          Xác thực email thành công. Bạn có thể đăng nhập.
        </p>
        <Link
          className="cinema-control cinema-control--primary"
          to="/login"
          replace
          state={{ email }}
        >
          Đăng nhập
        </Link>
      </>
    );
  }

  if (!token || malformed || rejected) {
    return (
      <>
        {malformed || rejected ? (
          <p role="alert">{invalidLink}</p>
        ) : (
          <p>Nhập email đăng ký để nhận liên kết xác thực mới.</p>
        )}
        <ResendVerificationForm initialEmail={email} />
      </>
    );
  }

  return (
    <>
      <p>Xác nhận địa chỉ email để hoàn tất đăng ký tài khoản.</p>
      {error && <p role="alert">{error}</p>}
      <button
        className="cinema-control cinema-control--primary"
        type="button"
        disabled={pending}
        onClick={() => void confirm()}
      >
        {pending ? 'Đang xác thực…' : 'Xác thực email'}
      </button>
    </>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const { state } = useLocation();
  const token = params.get('token');
  const email = typeof state?.email === 'string' ? state.email : '';

  return (
    <AuthPage title="Xác thực email">
      <VerifyEmail key={token} token={token} email={email} />
    </AuthPage>
  );
}
