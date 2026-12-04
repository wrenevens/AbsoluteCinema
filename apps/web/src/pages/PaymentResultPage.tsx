import { Link, useLocation } from 'react-router-dom';
import { PaymentSuccess } from '../components/PaymentSuccess';
import { readPaymentReceipt, type PaymentReceipt } from '../features/booking/paymentResult';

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
  const { search, state } = useLocation();
  const receipt = readPaymentReceipt(state);

  if (receipt) return <PaymentSuccess receipt={receipt} />;
  if (new URLSearchParams(search).get('preview') === '1') {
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
      <p>Kết quả sẽ hiển thị sau khi đơn đặt vé được xác nhận thanh toán.</p>
      <Link className="cinema-control" to="/">
        Về trang chủ
      </Link>
    </section>
  );
}
