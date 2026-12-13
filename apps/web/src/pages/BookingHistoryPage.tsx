import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookingTicketView } from '../components/BookingTicketView';
import { CatalogStatus } from '../components/CatalogStatus';
import { profileQuery } from '../features/auth/session';
import { bookingHistory, paymentLabels, ticketPath } from '../features/booking/tickets';

export function BookingHistoryPage() {
  const [page, setPage] = useState(1);
  const profile = useQuery(profileQuery);
  const history = useQuery({
    ...bookingHistory(profile.data?.email ?? '', page),
    enabled: Boolean(profile.data),
  });

  return (
    <section className="catalog-page payment-result" aria-labelledby="booking-history-title">
      <Link className="cinema-back" to="/account">
        ‹ Quản lý hồ sơ
      </Link>
      <h1 className="cinema-title" id="booking-history-title">
        Lịch sử mua vé
      </h1>
      {profile.isPending && <CatalogStatus message="Đang kiểm tra tài khoản…" />}
      {profile.isError && (
        <CatalogStatus message="Không tải được tài khoản." retry={() => void profile.refetch()} />
      )}
      {profile.data === null && (
        <Link className="cinema-control" to="/login" state={{ returnTo: '/account/bookings' }}>
          Đăng nhập để xem lịch sử
        </Link>
      )}
      {profile.data && history.isPending && <CatalogStatus message="Đang tải lịch sử mua vé…" />}
      {profile.data && history.isError && (
        <CatalogStatus
          message="Không tải được lịch sử mua vé."
          retry={() => void history.refetch()}
        />
      )}
      {profile.data && history.isSuccess && (
        <>
          {history.data.data.length === 0 && <CatalogStatus message="Chưa có đơn đặt vé." />}
          {history.data.data.map((ticket) => (
            <details key={ticket.id} className="booking-history__item">
              <summary>
                {ticket.movieTitle} ·{' '}
                {(ticket.paymentStatus === 'paid' && ticket.bookingCode) ||
                  paymentLabels[ticket.paymentStatus]}
              </summary>
              <BookingTicketView ticket={ticket} receivedAt={history.dataUpdatedAt} />
              <Link className="cinema-control" to={ticketPath(ticket.id)}>
                Mở chi tiết đơn
              </Link>
            </details>
          ))}
          {history.data.meta.pagination.totalPages > 1 && (
            <nav className="ticket-actions" aria-label="Trang lịch sử mua vé">
              <button
                className="cinema-control"
                type="button"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Trang trước
              </button>
              <span>
                {page} / {history.data.meta.pagination.totalPages}
              </span>
              <button
                className="cinema-control"
                type="button"
                disabled={page >= history.data.meta.pagination.totalPages}
                onClick={() => setPage(page + 1)}
              >
                Trang sau
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
