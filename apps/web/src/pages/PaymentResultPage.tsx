import { Link, useSearchParams } from 'react-router-dom';
import { BookingUnavailable } from '../components/BookingUnavailable';
import { PaymentSuccess } from '../components/PaymentSuccess';
import { LivePaymentResult } from '../components/LivePaymentResult';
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

export function PaymentResultPage() {
  const [params] = useSearchParams();
  if (params.get('bookingId')) return <LivePaymentResult bookingId={params.get('bookingId')!} />;
  if (params.get('preview') === '1') {
    const posterUrl = new URL(
      `${import.meta.env.BASE_URL}images/demo/train-to-busan.png`,
      window.location.origin,
    ).href;
    return <PaymentSuccess receipt={{ ...sampleReceipt, posterUrl }} preview />;
  }

  return (
    <section className="catalog-page movie-message" aria-labelledby="payment-result-title">
      <h1 className="cinema-title" id="payment-result-title">
        Chưa có kết quả thanh toán
      </h1>
      <BookingUnavailable message="Chưa thể xác minh trạng thái thanh toán hoặc tải vé điện tử từ Core.">
        <Link className="cinema-control" to="/">
          Về trang chủ
        </Link>
      </BookingUnavailable>
    </section>
  );
}
