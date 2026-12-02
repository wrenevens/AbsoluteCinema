import { Suspense, useLayoutEffect } from 'react';
import { Outlet, useLocation } from 'react-router';
import { Header } from '../components/Header/Header';
import './app.css';

export function AppLayout() {
  const { key } = useLocation();

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [key]);

  return (
    <div className="demo">
      <Header />
      <Suspense
        fallback={
          <p className="app-status" role="status">
            Đang tải…
          </p>
        }
      >
        <Outlet />
      </Suspense>
    </div>
  );
}
