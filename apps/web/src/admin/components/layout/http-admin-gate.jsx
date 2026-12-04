import { useState, useEffect } from 'react';
import { request, setAccessToken } from '@/admin/api/http-client';
import { useAdminData } from '@/admin/api/provider';
import { useAuth } from '@/admin/app/auth-context';

let restorePromise;
function restore() {
  if (!restorePromise)
    restorePromise = request('/auth/refresh', { method: 'POST' }).finally(() => {
      restorePromise = null;
    });
  return restorePromise;
}
export function HttpAdminGate({ children }) {
  const { profile, setProfile } = useAuth();
  const { reload, clear } = useAdminData();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  async function accept(session) {
    setAccessToken(session.accessToken);
    const user = await request('/auth/me');
    if (user.role !== 'admin') throw new Error('Bản tích hợp này chỉ hỗ trợ tài khoản admin.');
    await reload();
    setProfile(user);
    setReady(true);
  }
  useEffect(() => {
    let active = true;
    clear();
    restore()
      .then((session) => active && accept(session))
      .catch(() => {
        if (active) setAccessToken(null);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, []);
  async function login(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await accept(
        await request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
      );
      setPassword('');
    } catch (e) {
      setAccessToken(null);
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    try {
      await request('/auth/logout', { method: 'POST' });
    } catch (e) {
      setError(e.message);
      return;
    }
    setAccessToken(null);
    setProfile(null);
    clear();
    setReady(false);
  }
  if (ready && profile)
    return (
      <>
        {children}
        <button
          type="button"
          className="fixed bottom-4 right-4 z-50 rounded border bg-white p-2 text-sm"
          onClick={logout}
        >
          Đăng xuất API
        </button>
        {error && (
          <p role="alert" className="fixed bottom-16 right-4 bg-white p-2">
            {error}
          </p>
        )}
      </>
    );
  return (
    <div className="admin-theme mx-auto max-w-md p-8">
      <h1 className="text-xl font-semibold">Đăng nhập quản trị (Core API)</h1>
      <form className="mt-4 grid gap-3" onSubmit={login}>
        <label>
          Email
          <input
            className="block w-full rounded border p-2"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Mật khẩu
          <input
            className="block w-full rounded border p-2"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <button className="rounded border p-2" disabled={busy}>
          {busy ? 'Đang kết nối…' : 'Đăng nhập'}
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
    </div>
  );
}
