import { Outlet } from 'react-router-dom';
import { Navbar } from '../components/Navbar';

export function CustomerLayout() {
  return (
    <div className="app-shell customer-theme">
      <Navbar />
      <main>
        <Outlet />
      </main>
      <footer className="site-footer">
        <span>© 2026 Absolute Cinema</span>
        <span>Trải nghiệm điện ảnh trọn vẹn</span>
      </footer>
    </div>
  );
}
