import { Link, useLocation } from 'react-router';
import { AvatarMenuModal } from './AvatarMenuModal';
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

        <AvatarMenuModal />
      </div>
    </header>
  );
}
