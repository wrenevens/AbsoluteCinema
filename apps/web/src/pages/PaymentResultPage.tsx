import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ticket } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { BookingTicketView } from '../components/BookingTicketView';
import { CatalogStatus } from '../components/CatalogStatus';
import { PaymentSuccess } from '../components/PaymentSuccess';
import { customerBookingsApi, isGuestBooking } from '../customer/api/bookings';
import { profileQuery } from '../features/auth/session';
import type { PaymentReceipt } from '../features/booking/paymentResult';
import {
  bookingDetail,
  paymentLabels,
  recordCancellation,
  ticketQueryKey,
} from '../features/booking/tickets';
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
  const guest = isGuestBooking(id);
  const profile = useQuery({ ...profileQuery, enabled: !guest });
  const location = useLocation();
  const client = useQueryClient();
  const options = bookingDetail(profile.data?.email ?? '', id);
  const result = useQuery({
    ...options,
    ...(guest && {
      queryKey: [...ticketQueryKey, 'guest', 'detail', id],
      queryFn: ({ signal }: { signal: AbortSignal }) => customerBookingsApi.getGuest(id, signal),
    }),
    enabled: guest || Boolean(profile.data),
    refetchInterval: (query) => {
      const current = query.state.data;
      if (current?.paymentStatus === 'pending' || current?.paymentStatus === 'reconciling')
        return 5_000;
      return current?.ticketStatus === 'valid' ? 30_000 : false;
    },
  });
  const pay = useMutation({
    mutationFn: () => customerBookingsApi.pay(id),
    onSuccess: () => client.invalidateQueries({ queryKey: ticketQueryKey }),
  });
  const canLoadTicket = guest || Boolean(profile.data);
  const ticket = canLoadTicket && result.isSuccess ? result.data : undefined;
  const bankMode = ticket?.paymentMethod === 'ap-bank';
  const bankQr = ticket?.paymentStatus === 'pending' ? ticket.payment?.qr : null;

  if (!guest && profile.data === null) {
    return <GuestBookingResult returnTo={location.pathname + location.search} />;
  }

  return (
    <section className="catalog-page payment-result" aria-labelledby="payment-result-title">
      <h1 className="cinema-title" id="payment-result-title">
        {ticket?.ticketStatus === 'valid' && ticket.paymentStatus === 'paid'
          ? 'Thanh toán thành công'
          : 'Kết quả thanh toán'}
      </h1>
      {!guest && profile.isPending && <CatalogStatus message="Đang kiểm tra tài khoản…" />}
      {!guest && profile.isError && (
        <CatalogStatus message="Không tải được tài khoản." retry={() => void profile.refetch()} />
      )}
      {canLoadTicket && result.isPending && (
        <CatalogStatus message="Đang tải kết quả thanh toán…" />
      )}
      {canLoadTicket && result.isError && (
        <CatalogStatus
          message={
            result.error instanceof ApiError && result.error.status === 404
              ? 'Không tìm thấy đơn đặt vé trong phiên này.'
              : 'Không tải được kết quả thanh toán.'
          }
          retry={() => void result.refetch()}
        />
      )}
      {ticket && (
        <BookingTicketView
          ticket={ticket}
          receivedAt={result.dataUpdatedAt}
          onCancel={
            guest
              ? async () => recordCancellation(client, await customerBookingsApi.cancelGuest(id))
              : undefined
          }
        />
      )}
      {ticket?.paymentStatus === 'reconciling' && (
        <p className="payment-bank" role="status">
          {ticket.payment?.cancelRequested
            ? 'Đang xác minh yêu cầu hủy với AP Bank.'
            : 'Đang đối soát với AP Bank. Kết quả sẽ tự cập nhật.'}
        </p>
      )}
      {ticket?.paymentStatus === 'pending' && ticket.ticketStatus === 'pending' && bankQr && (
        <section className="payment-bank" aria-label="Thanh toán qua AP Bank">
          <QRCodeSVG
            value={bankQr.bankUrl}
            size={168}
            marginSize={3}
            title="Quét QR để mở AP Bank"
          />
          <a
            className="cinema-control cinema-control--primary"
            href={bankQr.bankUrl}
            target="_blank"
            rel="noreferrer"
          >
            Mở AP Bank để thanh toán
          </a>
          <p role="status">Trang này sẽ tự cập nhật khi AP Bank xác nhận.</p>
        </section>
      )}
      {ticket?.paymentStatus === 'pending' && ticket.ticketStatus === 'pending' && !bankQr && (
        <div className="ticket-actions">
          <button
            className="cinema-control cinema-control--primary"
            type="button"
            disabled={pay.isPending || (bankMode && Boolean(ticket.payment))}
            onClick={() => pay.mutate()}
          >
            {bankMode
              ? pay.isPending || ticket.payment
                ? 'Đang chuẩn bị mã QR…'
                : 'Tạo mã QR AP Bank'
              : pay.isPending
                ? 'Đang xác nhận…'
                : 'Xác nhận thanh toán giả lập'}
          </button>
          {pay.isError && <p role="alert">Chưa thể xác nhận thanh toán. Vui lòng thử lại.</p>}
          {!pay.isPending && !pay.isError && <p role="status">{paymentLabels.pending}</p>}
        </div>
      )}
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
