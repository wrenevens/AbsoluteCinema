import { Link, useLocation } from 'react-router';
import { MovieSearch } from './MovieSearch';
import './header.css';

export function Header() {
  const { key } = useLocation();

  return (
    <header className="demo-header">
      <div className="demo-header__inner">
        <Link className="demo-header__brand" to="/" aria-label="Absolute Cinema · Trang chủ">
          <img src="/images/demo/logo.png" width="52" height="52" alt="" />
        </Link>

        <MovieSearch key={key} />

        <div className="demo-header__avatar relative">
          <img src="/images/demo/avatar.png" width="39" height="39" alt="Ảnh đại diện" />
          <img
            className="absolute right-0 bottom-0"
            src="/images/demo/avatar-badge.svg"
            width="11"
            height="11"
            alt=""
          />
        </div>
      </div>
    </header>
  );
}
