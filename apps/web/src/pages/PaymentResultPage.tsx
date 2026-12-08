import { useQuery } from '@tanstack/react-query';
import { Ticket } from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { BookingTicketView } from '../components/BookingTicketView';
import { CatalogStatus } from '../components/CatalogStatus';
import { PaymentSuccess } from '../components/PaymentSuccess';
import { profileQuery } from '../features/auth/session';
import type { PaymentReceipt } from '../features/booking/paymentResult';
import { bookingDetail, paymentLabels } from '../features/booking/tickets';
import { uuidPattern } from '../features/movies/queries';
import { ApiError } from '../services/apiClient';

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

function BookingResult({ id }: { id: string }) {
  const profile = useQuery(profileQuery);
  const location = useLocation();
  const result = useQuery({
    ...bookingDetail(profile.data?.email ?? '', id),
    enabled: Boolean(profile.data),
    refetchInterval: (query) => {
      const current = query.state.data;
      if (current?.paymentStatus === 'pending') return 5_000;
      return current?.ticketStatus === 'valid' ? 30_000 : false;
    },
  });
  const ticket = profile.data && result.isSuccess ? result.data : undefined;

  if (profile.data === null) {
    return <GuestBookingResult returnTo={location.pathname + location.search} />;
  }

  return (
    <section className="catalog-page payment-result" aria-labelledby="payment-result-title">
      <h1 className="cinema-title" id="payment-result-title">
        {ticket?.paymentStatus === 'paid' ? 'Thanh toán thành công' : 'Kết quả thanh toán'}
      </h1>
      {profile.isPending && <CatalogStatus message="Đang kiểm tra tài khoản…" />}
      {profile.isError && (
        <CatalogStatus message="Không tải được tài khoản." retry={() => void profile.refetch()} />
      )}
      {profile.data && result.isPending && <CatalogStatus message="Đang tải kết quả thanh toán…" />}
      {profile.data && result.isError && (
        <CatalogStatus
          message={
            result.error instanceof ApiError && result.error.status === 404
              ? 'Không tìm thấy đơn đặt vé trong tài khoản của bạn.'
              : 'Không tải được kết quả thanh toán.'
          }
          retry={() => void result.refetch()}
        />
      )}
      {ticket && <BookingTicketView ticket={ticket} receivedAt={result.dataUpdatedAt} />}
      {ticket?.paymentStatus === 'pending' && <p role="status">{paymentLabels.pending}…</p>}
      <Link className="cinema-control payment-result__home" to="/lookup">
        Tra cứu vé
      </Link>
    </section>
  );
}

export function PaymentResultPage() {
  const [params] = useSearchParams();
  const id = params.get('bookingId');
  if (id && uuidPattern.test(id)) return <BookingResult key={id} id={id} />;

  if (!id && params.get('preview') === '1') {
    const posterUrl = new URL(
      `${import.meta.env.BASE_URL}images/demo/train-to-busan.png`,
      window.location.origin,
    ).href;
    return <PaymentSuccess receipt={{ ...sampleReceipt, posterUrl }} preview />;
  }

  return <GuestBookingResult />;
}
