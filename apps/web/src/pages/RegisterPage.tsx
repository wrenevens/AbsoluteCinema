import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthPage } from '../components/AuthPage';
import { RegistrationForm } from '../components/RegistrationForm';

export function RegisterPage() {
  const [email, setEmail] = useState('');

  return (
    <AuthPage title={email ? 'Kiểm tra email' : 'Đăng ký'}>
      {email ? (
        <>
          <div className="auth-page__notice" role="status">
            <p>Tài khoản đã được tạo.</p>
            <p>
              Mở liên kết xác thực trong email gửi đến <strong>{email}</strong> để đăng nhập.
            </p>
          </div>
          <Link className="cinema-control" to="/verify-email" state={{ email }}>
            Gửi lại email xác thực
          </Link>
          <Link className="auth-page__link" to="/login" state={{ email }}>
            Đến trang đăng nhập
          </Link>
        </>
      ) : (
        <>
          <RegistrationForm onRegistered={setEmail} />
          <p>
            Đã có tài khoản?{' '}
            <Link className="auth-page__link" to="/login">
              Đăng nhập
            </Link>
          </p>
        </>
      )}
    </AuthPage>
  );
}
