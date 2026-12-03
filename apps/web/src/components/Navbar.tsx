import { Link, useLocation } from 'react-router-dom';
import { AvatarMenu } from './AvatarMenu';
import { MovieSearch } from './MovieSearch';

export function Navbar() {
  const { pathname, search } = useLocation();
  const term = new URLSearchParams(search).get('search') ?? '';

  return (
    <header className="cinema-header">
      <div className="cinema-header__inner">
        <Link className="cinema-header__brand" to="/" aria-label="Absolute Cinema · Trang chủ">
          <img src="/absolute-cinema.png" width="52" height="52" alt="" />
        </Link>
        <MovieSearch key={`${pathname}:${term}`} initialSearch={term} />
        <AvatarMenu />
      </div>
    </header>
  );
}
