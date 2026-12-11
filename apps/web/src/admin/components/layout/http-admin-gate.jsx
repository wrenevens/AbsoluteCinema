import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { profileQuery, signIn, useSignOut } from '@/features/auth/session';
import { useAdminData } from '@/admin/api/provider';
import { AuthProvider } from '@/admin/app/auth-context';

export function HttpAdminGate({ children }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const profile = useQuery(profileQuery);
  const signOut = useSignOut();
  const login = useMutation({
    mutationFn: (fields) => signIn(fields.get('email'), fields.get('password')),
    onSuccess: (user) => client.setQueryData(profileQuery.queryKey, user),
  });
  const user = profile.data;
  const allowed =
    user?.role === 'admin' || (['staff', 'manager'].includes(user?.role) && user.cinemaId);
  const logout = () =>
    signOut.mutate(undefined, { onSuccess: () => void navigate('/', { replace: true }) });
  const logoutError = signOut.isError ? 'Không thể đăng xuất. Vui lòng thử lại.' : '';

  if (allowed) {
    return (
      <AdminSession key={`${user.id}:${user.role}:${user.cinemaId}`} user={user}>
        {children({ logout, signingOut: signOut.isPending, error: logoutError })}
      </AdminSession>
    );
  }

  return (
    <div className="admin-theme mx-auto max-w-md p-8">
      <h1 className="text-xl font-semibold">Đăng nhập quản trị (Core API)</h1>
      {profile.isPending ? (
        <p role="status">Đang kiểm tra phiên đăng nhập…</p>
      ) : user ? (
        <div className="mt-4 grid gap-3">
          <p role="alert">Tài khoản này chưa có quyền truy cập trang quản trị.</p>
          <button
            type="button"
            className="rounded border p-2"
            onClick={logout}
            disabled={signOut.isPending}
          >
            Đăng xuất
          </button>
          {logoutError && <p role="alert">{logoutError}</p>}
        </div>
      ) : (
        <form
          className="mt-4 grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            login.mutate(new FormData(event.currentTarget));
          }}
        >
          <label>
            Email
            <input
              className="block w-full rounded border p-2"
              name="email"
              type="email"
              autoComplete="username"
              required
            />
          </label>
          <label>
            Mật khẩu
            <input
              className="block w-full rounded border p-2"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          <button className="rounded border p-2" disabled={login.isPending}>
            {login.isPending ? 'Đang kết nối…' : 'Đăng nhập'}
          </button>
          {login.isError && (
            <p role="alert">Không thể đăng nhập. Kiểm tra thông tin tài khoản và thử lại.</p>
          )}
        </form>
      )}
    </div>
  );
}

function AdminSession({ user, children }) {
  const { reload, clear } = useAdminData();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState('loading');
  const cinemaId = user.role === 'admin' ? undefined : user.cinemaId;

  useEffect(() => {
    let active = true;
    reload(cinemaId).then(
      () => active && setState('ready'),
      () => active && setState('error'),
    );
    return () => {
      active = false;
      clear();
    };
  }, [attempt, cinemaId, clear, reload]);

  if (state === 'loading')
    return (
      <p className="p-8" role="status">
        Đang tải dữ liệu quản trị…
      </p>
    );
  if (state === 'error')
    return (
      <div className="p-8">
        <p role="alert">Không tải được dữ liệu quản trị.</p>
        <button
          type="button"
          className="rounded border p-2"
          onClick={() => {
            setState('loading');
            setAttempt((value) => value + 1);
          }}
        >
          Thử lại
        </button>
      </div>
    );
  return <AuthProvider profile={user}>{children}</AuthProvider>;
}
