import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { AuthPage } from '../components/AuthPage';
import { CatalogStatus } from '../components/CatalogStatus';
import { phonePattern } from '../components/TicketContactFields';
import { profileQuery } from '../features/auth/session';

export function EditProfilePage() {
  const profile = useQuery(profileQuery);
  const { pathname } = useLocation();

  return (
    <AuthPage title="Chỉnh sửa hồ sơ" backTo="/account" backLabel="Hồ sơ">
      {profile.isPending && <CatalogStatus message="Đang tải hồ sơ…" />}
      {profile.isError && (
        <CatalogStatus message="Không tải được hồ sơ." retry={() => void profile.refetch()} />
      )}
      {profile.data === null && (
        <Link className="cinema-control" to="/login" state={{ returnTo: pathname }}>
          Đăng nhập để chỉnh sửa hồ sơ
        </Link>
      )}
      {profile.data && (
        <form key={profile.data.email} onSubmit={(event) => event.preventDefault()}>
          <label>
            Họ và tên
            <input
              autoComplete="name"
              defaultValue={profile.data.fullName ?? ''}
              maxLength={100}
              name="fullName"
              required
            />
          </label>
          <label>
            Email đăng nhập
            <input type="email" value={profile.data.email} readOnly />
          </label>
          <label>
            Số điện thoại
            <input
              autoComplete="tel"
              defaultValue={profile.data.phoneNumber ?? ''}
              maxLength={30}
              name="phoneNumber"
              pattern={phonePattern}
              type="tel"
            />
          </label>
          <p className="auth-form__hint">Chưa thể lưu thay đổi.</p>
          <div className="account-actions">
            <Link className="cinema-control" to="/account">
              Hủy
            </Link>
            <button className="cinema-control cinema-control--primary" type="submit" disabled>
              Lưu thay đổi
            </button>
          </div>
        </form>
      )}
    </AuthPage>
  );
}
