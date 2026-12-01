import { useEffect, useRef, useState } from 'react';
import { AdminCatalogPage } from './pages/AdminCatalogPage';
import { LoginPage } from './pages/LoginPage';
import { AdminCatalogExtras } from './pages/AdminCatalogExtras';
import { CustomerBookingPage } from './pages/CustomerBookingPage';
import { StaffCheckInPage } from './pages/StaffCheckInPage';
import { refreshSession, logout } from './services';

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState('cinema');
  const [adminMode, setAdminMode] = useState(false);
  const refreshStarted = useRef(false);

  useEffect(() => {
    if (refreshStarted.current) return;
    refreshStarted.current = true;
    refreshSession()
      .then((userInfo) => {
        if (userInfo) setUser(userInfo);
      })
      .finally(() => setChecking(false));
  }, []);

  if (checking) {
    return (
      <div className="grid min-h-screen place-items-center text-slate-500">
        Đang kiểm tra phiên đăng nhập...
      </div>
    );
  }

  if (!user && !adminMode) {
    return <CustomerBookingPage onAdmin={() => setAdminMode(true)} />;
  }

  if (!user && adminMode) {
    return (
      <LoginPage
        onLogin={(u) => {
          setUser(u);
          setAdminMode(false);
        }}
        onCancel={() => setAdminMode(false)}
      />
    );
  }

  if (user.role === 'staff') {
    return (
      <div className="min-h-screen bg-slate-100">
        <header className="flex items-center justify-between bg-slate-950 px-6 py-4 text-white">
          <b>ABSOLUTE CINEMA · STAFF</b>
          <button
            onClick={async () => {
              await logout();
              setUser(null);
            }}
            className="rounded-lg border border-slate-600 px-4 py-2 text-sm"
          >
            Đăng xuất
          </button>
        </header>
        <StaffCheckInPage />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="flex items-center justify-between bg-slate-950 px-6 py-4 text-white">
        <div>
          <p className="font-bold">ABSOLUTE CINEMA</p>
          <p className="text-xs text-slate-400">Management Console ({user.email})</p>
        </div>
        <button
          onClick={async () => {
            await logout();
            setUser(null);
          }}
          className="rounded-lg border border-slate-600 px-4 py-2 text-sm hover:bg-slate-800"
        >
          Đăng xuất
        </button>
      </header>
      <nav className="mx-auto flex max-w-7xl gap-2 px-4 pt-5">
        <button
          onClick={() => setTab('cinema')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold ${
            tab === 'cinema' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-700'
          }`}
        >
          Rạp, phòng, ghế & giá
        </button>
        <button
          onClick={() => setTab('catalog')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold ${
            tab === 'catalog' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-700'
          }`}
        >
          Phim, thể loại, combo & suất chiếu
        </button>
      </nav>
      {tab === 'cinema' ? <AdminCatalogPage /> : <AdminCatalogExtras user={user} />}
    </div>
  );
}