import { Ticket } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { LivePaymentResult } from '../components/LivePaymentResult';
import { PaymentSuccess } from '../components/PaymentSuccess';
import type { PaymentReceipt } from '../features/booking/paymentResult';

const sampleReceipt: PaymentReceipt = {
  bookingCode: 'AC-DEMO-2026',
  movieTitle: 'Train to Busan',
  cinemaName: 'Cinema Central',
  auditoriumName: 'Room 1',
  startsAt: '2026-12-12T19:30:00+07:00',
  seats: ['F7', 'F8'],
  totalAmount: 240_000,
};

function GuestBookingResult({ returnTo }: { returnTo?: string }) {
  return (
    <section className="catalog-page payment-result" aria-labelledby="payment-result-title">
      <article className="payment-receipt guest-result">
        <Ticket size={28} className="guest-result__icon" aria-hidden="true" />
        <h1 className="cinema-title" id="payment-result-title">
          Kết quả đặt vé
        </h1>
        <p>Chưa có thông tin vé trên trang này.</p>
        <p>Nếu đã đặt vé, hãy dùng mã đặt vé, email và số điện thoại để tra cứu.</p>
        <div className="ticket-actions">
          <Link className="cinema-control cinema-control--primary" to="/lookup">
            Tra cứu vé
          </Link>
          {returnTo ? (
            <Link className="cinema-control" to="/login" state={{ returnTo }}>
              Đăng nhập để xem đơn đặt vé
            </Link>
          ) : (
            <Link className="cinema-control" to="/showtimes">
              Xem lịch chiếu
            </Link>
          )}
        </div>
      </article>
    </section>
  );
}

export function PaymentResultPage() {
  const [params] = useSearchParams();
  const id = params.get('bookingId');
  if (id) return <LivePaymentResult key={id} bookingId={id} />;

  if (params.get('preview') === '1') {
    const posterUrl = new URL(
      `${import.meta.env.BASE_URL}images/demo/train-to-busan.png`,
      window.location.origin,
    ).href;
    return <PaymentSuccess receipt={{ ...sampleReceipt, posterUrl }} preview />;
  }

  return <GuestBookingResult />;
}
