import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthPage } from '../components/AuthPage';
import { PasswordForm } from '../components/PasswordForm';
import { verificationTokenPattern } from '../features/auth/registration';
import { clearCustomerSession, resetCustomerPassword } from '../features/auth/session';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const token = params.get('token');

  async function save(newPassword: string) {
    if (!token) return;
    await resetCustomerPassword(token, newPassword);
    await clearCustomerSession(client);
    void navigate('/login', { replace: true, state: { passwordUpdated: true } });
  }

  return (
    <AuthPage title="Đặt lại mật khẩu">
      {token && verificationTokenPattern.test(token) ? (
        <PasswordForm key={token} onSave={save} />
      ) : (
        <p role="alert">Liên kết đặt lại mật khẩu không hợp lệ.</p>
      )}
      <Link className="auth-page__link" to="/forgot-password" replace>
        Yêu cầu liên kết mới
      </Link>
    </AuthPage>
  );
}
