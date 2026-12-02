import { NavLink, Outlet, Link } from 'react-router-dom';

const links = [
  ['/', '← Về trang khách'],
  ['/admin', 'Tổng quan'],
  ['/admin/movies', 'Phim'],
  ['/admin/cinemas', 'Cụm rạp'],
  ['/admin/showtimes', 'Suất chiếu'],
  ['/admin/bookings', 'Đặt vé'],
  ['/admin/reports', 'Báo cáo'],
];

export function AdminLayout() {
  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <Link className="brand" to="/admin">
          <span className="brand-mark">AC</span>
          <span>ADMIN</span>
        </Link>
        <nav aria-label="Điều hướng quản trị">
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === '/admin'}>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-user">
          <span className="avatar">A</span>
          <span>
            <strong>Admin</strong>
            <small>Quản trị viên</small>
          </span>
        </div>
      </aside>
      <section className="admin-content">
        <header className="admin-topbar">
          <span>Quản trị hệ thống</span>
          <span className="status-dot">● Đang hoạt động</span>
        </header>
        <main>
          <Outlet />
        </main>
      </section>
    </div>
  );
}
