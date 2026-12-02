import { Link } from 'react-router';

export function MovieNotFound() {
  return (
    <main className="app-status">
      <h1 className="demo-section-title">Không tìm thấy phim.</h1>
      <Link className="app-status__link" to="/">
        Về trang chủ
      </Link>
    </main>
  );
}
