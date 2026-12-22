import { Menu } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { AvatarMenu } from './AvatarMenu';
import { MovieSearch } from './MovieSearch';

const links = [
  { to: '/', label: 'Trang chủ' },
  { to: '/lookup', label: 'Tra cứu vé' },
  { to: '/chat', label: 'Trợ lý' },
];

function Navigation({
  compact = false,
  onNavigate,
}: {
  compact?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <nav
      className={`cinema-header__nav cinema-header__nav--${compact ? 'compact' : 'desktop'}`}
      aria-label="Điều hướng chính"
    >
      {links.map(({ to, label }) => (
        <NavLink key={to} to={to} end onClick={onNavigate}>
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

export function Navbar() {
  const { pathname, search } = useLocation();
  const term = new URLSearchParams(search).get('search') ?? '';
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function dismissOutside(event: PointerEvent) {
      const details = menu.current;
      if (details?.open && event.target instanceof Node && !details.contains(event.target)) {
        details.open = false;
      }
    }

    document.addEventListener('pointerdown', dismissOutside);
    return () => document.removeEventListener('pointerdown', dismissOutside);
  }, []);

  function closeMenu() {
    if (menu.current) menu.current.open = false;
  }

  return (
    <header className="cinema-header">
      <div className="cinema-header__inner">
        <Link className="cinema-header__brand" to="/" aria-label="Absolute Cinema · Trang chủ">
          <img src="/absolute-cinema.png" width="48" height="48" alt="" />
        </Link>
        <Navigation />
        <MovieSearch key={`${pathname}:${term}`} initialSearch={term} />
        <details
          key={pathname}
          ref={menu}
          className="cinema-header__menu"
          onBlur={(event) => {
            // Touching a link can blur the summary without focusing the link.
            if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
              closeMenu();
            }
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || !menu.current?.open) return;
            closeMenu();
            menu.current.querySelector('summary')?.focus();
          }}
        >
          <summary className="cinema-control" aria-label="Mở điều hướng">
            <Menu size={20} aria-hidden="true" />
          </summary>
          <Navigation compact onNavigate={closeMenu} />
        </details>
        <AvatarMenu />
      </div>
    </header>
  );
}
