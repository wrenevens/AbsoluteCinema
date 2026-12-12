import { useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { profileQuery, signIn, useSignOut } from '@/features/auth/session';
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
    <main>
      <PageShell className="max-w-md">
        <Card className="grid gap-4 p-4 md:p-6">
          <h1 className="text-3xl font-bold tracking-heading">Đăng nhập quản trị</h1>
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
            <form className="grid gap-4" onSubmit={submit}>
              {profile.isError && <p role="alert">Không thể kết nối để khôi phục phiên.</p>}
              <label className="grid gap-2 text-sm font-medium">
                Email
                <Input name="email" type="email" autoComplete="username" required />
              </label>
              <label className="grid gap-2 text-sm font-medium">
                Mật khẩu
                <Input name="password" type="password" autoComplete="current-password" required />
              </label>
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
    </main>
  );
}

function AdminSession({ user, children }) {
  const client = useQueryClient();
  useEffect(() => () => client.removeQueries({ queryKey: ['admin'] }), [client]);

  return <AuthProvider profile={user}>{children}</AuthProvider>;
}
