import { useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { profileQuery, signIn, useSignOut } from '@/features/auth/session';
import { useAdminData } from '@/admin/api/provider';
import { AuthProvider } from '@/admin/app/auth-context';
import { Button } from '@/admin/components/ui/button';
import { Card } from '@/admin/components/ui/card';
import { Input } from '@/admin/components/ui/input';
import { PageShell } from '@/admin/templates';

export function HttpAdminGate({ children }) {
  const profile = useQuery(profileQuery);
  const client = useQueryClient();
  const logout = useSignOut();
  const navigate = useNavigate();
  const login = useMutation({
    mutationFn: ({ email, password }) => signIn(email, password),
    onSuccess: (user) => client.setQueryData(profileQuery.queryKey, user),
  });
  const user = profile.data;
  const allowed =
    user?.role === 'admin' || (['staff', 'manager'].includes(user?.role) && Boolean(user.cinemaId));

  if (allowed) {
    return (
      <AdminSession key={`${user.id}:${user.role}:${user.cinemaId}`} user={user}>
        {children}
      </AdminSession>
    );
  }

  function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    login.mutate(
      { email: values.get('email'), password: values.get('password') },
      { onSuccess: () => form.reset() },
    );
  }

  return (
    <div className="admin-theme">
      <PageShell className="max-w-md">
        <Card className="gap-4 p-6 text-black">
          <h1 className="text-xl font-semibold">Đăng nhập quản trị</h1>
          {profile.isPending ? (
            <p role="status">Đang kiểm tra phiên đăng nhập…</p>
          ) : user ? (
            <>
              <p role="alert">Tài khoản này chưa có quyền truy cập trang quản trị.</p>
              <Button
                onClick={() =>
                  logout.mutate(undefined, {
                    onSuccess: () => void navigate('/', { replace: true }),
                  })
                }
                disabled={logout.isPending}
              >
                Đăng xuất
              </Button>
              {logout.isError && <p role="alert">Không thể đăng xuất. Vui lòng thử lại.</p>}
            </>
          ) : (
            <form className="grid gap-3" onSubmit={submit}>
              {profile.isError && <p role="alert">Không thể kết nối để khôi phục phiên.</p>}
              <label className="grid gap-1">
                Email
                <Input name="email" type="email" autoComplete="username" required />
              </label>
              <label className="grid gap-1">
                Mật khẩu
                <Input name="password" type="password" autoComplete="current-password" required />
              </label>
              <p className="text-sm">Example account: admin@cinema.local / Admin@123456</p>
              <Button type="submit" disabled={login.isPending}>
                {login.isPending ? 'Đang đăng nhập…' : 'Đăng nhập'}
              </Button>
              {login.isError && (
                <p role="alert">
                  {login.error.status === 401
                    ? 'Email hoặc mật khẩu không hợp lệ.'
                    : 'Không thể đăng nhập. Kiểm tra trạng thái tài khoản và thử lại.'}
                </p>
              )}
            </form>
          )}
        </Card>
      </PageShell>
    </div>
  );
}

function AdminSession({ user, children }) {
  const { reload, clear } = useAdminData();
  const client = useQueryClient();
  const logout = useSignOut();
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState('loading');
  const [loadError, setLoadError] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(() => (active ? reload(user.cinemaId) : undefined))
      .then(() => {
        if (active) setState('ready');
      })
      .catch((error) => {
        if (!active) return;
        setLoadError(error);
        setState('error');
      });
    return () => {
      active = false;
      clear();
      client.removeQueries({ queryKey: ['admin'] });
    };
  }, [attempt, clear, client, reload, user.cinemaId]);

  if (state !== 'ready') {
    return (
      <div className="admin-theme">
        <PageShell>
          {state === 'loading' ? (
            <p role="status">Đang tải dữ liệu quản trị…</p>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <p role="alert">
                {loadError?.status === 429
                  ? 'Đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.'
                  : 'Không thể tải dữ liệu quản trị.'}
              </p>
              <Button
                onClick={() => {
                  setState('loading');
                  setAttempt(attempt + 1);
                }}
              >
                Thử lại
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  logout.mutate(undefined, {
                    onSuccess: () => void navigate('/', { replace: true }),
                  })
                }
                disabled={logout.isPending}
              >
                Đăng xuất
              </Button>
              {logout.isError && <p role="alert">Không thể đăng xuất. Vui lòng thử lại.</p>}
            </div>
          )}
        </PageShell>
      </div>
    );
  }

  return <AuthProvider profile={user}>{children}</AuthProvider>;
}
