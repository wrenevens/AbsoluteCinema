import { Link } from 'react-router-dom';

export function BookingPage({ title }: { title: string }) {
  return (
    <section className="catalog-page movie-message">
      <h1 className="cinema-title">{title}</h1>
      <p>Dịch vụ đặt vé hiện chưa mở.</p>
      <Link className="cinema-control" to="/">
        Trở về trang chủ
      </Link>
    </section>
  );
}
