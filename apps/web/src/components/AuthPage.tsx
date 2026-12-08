import { useId, type PropsWithChildren } from 'react';
import { Link } from 'react-router-dom';
import '../styles/auth.css';

export function AuthPage({
  title,
  backTo = '/',
  backLabel = 'Trang chủ',
  children,
}: PropsWithChildren<{ title: string; backTo?: string; backLabel?: string }>) {
  const headingId = useId();
  return (
    <section className="catalog-page account-page auth-page" aria-labelledby={headingId}>
      <Link className="cinema-back" to={backTo}>
        ‹ {backLabel}
      </Link>
      <h1 className="cinema-title" id={headingId}>
        {title}
      </h1>
      <div className="auth-page__content">{children}</div>
    </section>
  );
}
