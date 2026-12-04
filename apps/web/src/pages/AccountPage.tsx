import { useQuery } from '@tanstack/react-query';
import { Link, Navigate } from 'react-router-dom';
import { AccountDetails } from '../components/AccountDetails';
import { AccountActions } from '../components/AccountActions';
import { CatalogStatus } from '../components/CatalogStatus';
import { profileQuery, useSignOut } from '../features/auth/session';

export function AccountPage() {
  const profile = useQuery(profileQuery);
  const logout = useSignOut();

  if (logout.isSuccess) return <Navigate to="/" replace />;
  if (profile.isSuccess && !profile.data && !logout.isPending) {
    return <Navigate to="/login" replace />;
  }

  return (
    <section className="catalog-page account-page" aria-labelledby="account-title">
      <Link className="cinema-back" to="/">
        ‹ Trang chủ
      </Link>
      <h1 className="cinema-title" id="account-title">
        Quản lý hồ sơ
      </h1>
      {profile.isPending && <CatalogStatus message="Đang tải hồ sơ…" />}
      {profile.isError && (
        <CatalogStatus message="Không tải được hồ sơ." retry={() => void profile.refetch()} />
      )}
      {profile.data && (
        <>
          <AccountDetails profile={profile.data} />
          <AccountActions />
          <button
            className="cinema-control"
            onClick={() => logout.mutate()}
            type="button"
            disabled={logout.isPending}
          >
            {logout.isPending ? 'Đang đăng xuất…' : 'Đăng xuất'}
          </button>
          {logout.isError && <p role="alert">Không thể đăng xuất. Vui lòng thử lại.</p>}
        </>
      )}
    </section>
  );
}
