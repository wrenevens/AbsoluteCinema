import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { AuthPage } from '../components/AuthPage';
import { CatalogStatus } from '../components/CatalogStatus';
import { PasswordForm } from '../components/PasswordForm';
import {
  changeCustomerPassword,
  clearCustomerSession,
  profileQuery,
} from '../features/auth/session';
import { ApiError } from '../services/apiClient';

export function ChangePasswordPage() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const profile = useQuery(profileQuery);

  async function save(newPassword: string, currentPassword: string) {
    try {
      await changeCustomerPassword(currentPassword, newPassword);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error;
      await clearCustomerSession(client);
      return;
    }
    await clearCustomerSession(client);
    void navigate('/login', {
      replace: true,
      state: { email: profile.data?.email, passwordUpdated: true },
    });
  }

  return (
    <AuthPage title="Đổi mật khẩu">
      {profile.isPending && <CatalogStatus message="Đang kiểm tra phiên đăng nhập…" />}
      {profile.isError && (
        <CatalogStatus
          message="Không kiểm tra được phiên đăng nhập."
          retry={() => void profile.refetch()}
        />
      )}
      {profile.data && <PasswordForm change onSave={save} />}
      {profile.data === null && (
        <Link className="cinema-control" to="/login">
          Đăng nhập để đổi mật khẩu
        </Link>
      )}
    </AuthPage>
  );
}
