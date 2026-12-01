import { useState } from 'react';
import { login } from '../services';

export function LoginPage({ onLogin, onCancel }) {
  const [email, setEmail] = useState('admin@absolutecinema.local');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const user = await login(email, password);
      if (!['admin', 'manager', 'staff'].includes(user.role)) {
        setError('Tài khoản không có quyền quản trị');
        return;
      }
      onLogin(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function handleDevBypass() {
    onLogin({
      id: 'dev-admin-001',
      email: 'admin@absolutecinema.local',
      fullName: 'Dev Admin',
      role: 'admin',
    });
  }

  return (
    <main className="grid min-h-screen place-items-center bg-slate-950 p-5">
      <form onSubmit={submit} className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl">
        <div className="mb-6">
          <div className="mb-4 flex justify-between">
            <p className="text-sm font-semibold uppercase tracking-[.25em] text-indigo-600">
              Absolute Cinema
            </p>
            {onCancel && (
              <button type="button" onClick={onCancel} className="text-sm text-slate-500">
                ← Quay lại đặt vé
              </button>
            )}
          </div>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">Đăng nhập quản trị</h1>
          <p className="mt-2 text-sm text-slate-500">
            Đăng nhập bằng tài khoản quản trị hoặc nhân viên rạp.
          </p>
        </div>

        <label className="mb-1 block text-sm font-medium">Email</label>
        <input
          className="mb-4 w-full rounded-lg border p-3"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <label className="mb-1 block text-sm font-medium">Mật khẩu</label>
        <input
          className="mb-4 w-full rounded-lg border p-3"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <button
          disabled={busy}
          className="w-full rounded-lg bg-indigo-600 p-3 font-semibold text-white disabled:opacity-50"
        >
          {busy ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>

        <div className="mt-4 border-t pt-4">
          <button
            type="button"
            onClick={handleDevBypass}
            className="w-full rounded-lg border border-amber-400 bg-amber-50 p-2.5 text-sm font-semibold text-amber-900 hover:bg-amber-100"
          >
            Vào nhanh Quản trị (Dev Mode — Bỏ qua Auth)
          </button>
        </div>

        {error && (
          <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
        )}
      </form>
    </main>
  );
}