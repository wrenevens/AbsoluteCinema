import { Link, NavLink } from 'react-router-dom';

export function Navbar() {
  return (
    <header className="site-header">
      <Link className="brand" to="/" aria-label="Absolute Cinema - Trang chủ">
        <span className="brand-mark">AC</span>
        <span>
          ABSOLUTE<span className="brand-accent">CINEMA</span>
        </span>
      </Link>
      <nav className="main-nav" aria-label="Điều hướng chính">
        <NavLink to="/movies">Phim</NavLink>
        <NavLink to="/showtimes">Lịch chiếu</NavLink>
        <NavLink to="/lookup">Tra cứu vé</NavLink>
      </nav>
      <div className="header-actions">
        <Link className="button button-ghost" to="/login">
          Đăng nhập
        </Link>
        <Link className="button button-primary" to="/movies">
          Đặt vé
        </Link>
      </div>
    </header>
  );
}
