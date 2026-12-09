import { useMutation, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { useRef } from 'react';
import {
  customerBookingsApi,
  type BookingTicket,
  type PublicBookingTicket,
} from '../customer/api/bookings';
import { withAccessToken } from '../features/auth/session';
import { buildCheckInCode } from '../features/booking/checkInCode';
import { formatReceiptShowtime } from '../features/booking/paymentResult';
import { formatBookingPrice } from '../features/booking/preview';
import {
  bookingLookupNotFound,
  paymentLabels,
  recordCancellation,
  ticketLabels,
  ticketQrText,
  ticketStatusAt,
  useTicketDeadline,
} from '../features/booking/tickets';
import { seatLabel } from '../features/booking/venues';
import { ApiError } from '../services/apiClient';
import { MoviePoster } from './MoviePoster';
import { BookingCode } from './PaymentSuccess';
import '../styles/payment-result.css';

function CancelTicket({ onCancel }: { onCancel: () => Promise<void> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const cancel = useMutation({
    mutationFn: onCancel,
    onSuccess: () => {
      dialog.current?.close();
    },
  });

  async function confirm() {
    if (submitting.current || cancel.isSuccess) return;
    submitting.current = true;
    try {
      await cancel.mutateAsync();
    } catch {
      // The dialog displays the mutation error.
    } finally {
      submitting.current = false;
    }
  }

  return (
    <>
      <button
        className="cinema-control"
        type="button"
        disabled={cancel.isSuccess}
        onClick={() => {
          cancel.reset();
          dialog.current?.showModal();
        }}
      >
        {cancel.isSuccess ? 'Đã hủy vé' : 'Hủy vé'}
      </button>
      <dialog
        ref={dialog}
        className="ticket-cancel"
        aria-label="Xác nhận hủy vé"
        onCancel={(event) => {
          if (submitting.current) event.preventDefault();
        }}
      >
        <h3>Hủy đặt vé?</h3>
        <p>Ghế sẽ được trả lại cho suất chiếu.</p>
        {cancel.isError && (
          <p role="alert">
            {cancel.error instanceof ApiError && cancel.error.status === 409
              ? 'Đơn này hiện không đủ điều kiện hủy.'
              : cancel.error instanceof ApiError && cancel.error.status === 404
                ? bookingLookupNotFound
                : cancel.error instanceof ApiError && cancel.error.status === 429
                  ? 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.'
                  : 'Không thể hủy vé. Vui lòng thử lại.'}
          </p>
        )}
        <div className="ticket-actions">
          <button
            className="cinema-control"
            type="button"
            disabled={cancel.isPending}
            onClick={() => dialog.current?.close()}
          >
            Quay lại
          </button>
          <button
            className="cinema-control cinema-control--primary"
            type="button"
            disabled={cancel.isPending || cancel.isSuccess}
            onClick={() => void confirm()}
          >
            {cancel.isPending ? 'Đang hủy…' : 'Xác nhận hủy'}
          </button>
        </div>
      </dialog>
    </>
  );
}

export function BookingTicketView({
  ticket,
  receivedAt,
  onCancel,
}: {
  ticket: PublicBookingTicket | BookingTicket;
  receivedAt: number;
  onCancel?: () => Promise<void>;
}) {
  const client = useQueryClient();
  const ticketElement = useRef<HTMLElement>(null);
  const end = Date.parse(ticket.endsAt);
  const ended = useTicketDeadline(end, receivedAt, ticket.serverTime);
  const cancelClosed = useTicketDeadline(
    ticket.canCancel && ticket.cancelUntil ? Date.parse(ticket.cancelUntil) : undefined,
    receivedAt,
    ticket.serverTime,
  );
  const status = ticketStatusAt(ticket, ended ? end : Date.parse(ticket.serverTime));
  const showQr = ticket.paymentStatus === 'paid' && status === 'valid';
  const qrValue =
    'id' in ticket && ticket.showtimeId && ticket.qrToken
      ? buildCheckInCode(ticket.showtimeId, ticket.qrToken)
      : ticketQrText(ticket);
  const cancel =
    onCancel ??
    ('id' in ticket
      ? async () => {
          const cancelled = await withAccessToken((token) =>
            customerBookingsApi.cancel(token, ticket.id),
          );
          await recordCancellation(client, cancelled);
        }
      : undefined);
  const canCancel = ticket.canCancel && !cancelClosed && Boolean(cancel);
  const day = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'full',
  }).format(new Date(ticket.startsAt));
  const time = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  function print() {
    const element = ticketElement.current;
    if (!element) return;
    element.dataset.printing = '';
    try {
      window.print();
    } finally {
      delete element.dataset.printing;
    }
  }

  return (
    <article
      className="payment-receipt booking-ticket"
      ref={ticketElement}
      aria-label="Thông tin vé"
    >
      <header className="payment-receipt__venue booking-ticket__intro">
        <div className="booking-ticket__poster">
          <MoviePoster url={ticket.posterUrl} alt={`Poster phim ${ticket.movieTitle}`} />
        </div>
        <div>
          <h2>{ticket.movieTitle}</h2>
          <p>{[ticket.cinemaName, ticket.auditoriumName].filter(Boolean).join(' · ')}</p>
        </div>
      </header>
      <BookingCode key={ticket.bookingCode} code={ticket.bookingCode} />
      <dl className="payment-receipt__details">
        <div>
          <dt>Ngày chiếu</dt>
          <dd>
            <time dateTime={ticket.startsAt}>{day}</time>
          </dd>
        </div>
        <div>
          <dt>Giờ bắt đầu</dt>
          <dd>
            <time dateTime={ticket.startsAt}>{time.format(new Date(ticket.startsAt))}</time>
          </dd>
        </div>
        <div>
          <dt>Giờ kết thúc</dt>
          <dd>
            <time dateTime={ticket.endsAt}>{formatReceiptShowtime(ticket.endsAt)}</time>
          </dd>
        </div>
        <div>
          <dt>Ghế</dt>
          <dd>
            {ticket.seats.map(({ rowNo, colNo }) => seatLabel(rowNo, colNo)).join(', ') ||
              'Chưa có thông tin ghế'}
          </dd>
        </div>
        {ticket.combos.length > 0 && (
          <div>
            <dt>Combo</dt>
            <dd>{ticket.combos.map(({ name, quantity }) => `${quantity} × ${name}`).join(', ')}</dd>
          </div>
        )}
        <div>
          <dt>Thanh toán</dt>
          <dd>{paymentLabels[ticket.paymentStatus]}</dd>
        </div>
        <div>
          <dt>Trạng thái vé</dt>
          <dd role="status">{ticketLabels[status]}</dd>
        </div>
        {ticket.refundStatus && (
          <div>
            <dt>Hoàn tiền</dt>
            <dd>{ticket.refundStatus === 'refunded' ? 'Đã hoàn tiền' : 'Đang chờ hoàn tiền'}</dd>
          </div>
        )}
      </dl>
      {showQr && (
        <figure className="booking-ticket__qr">
          <QRCodeSVG
            value={qrValue}
            size={220}
            level="M"
            marginSize={4}
            title={`Mã QR vé ${ticket.bookingCode}`}
          />
          <figcaption>
            <code>{ticket.bookingCode}</code>
          </figcaption>
        </figure>
      )}
      <dl className="payment-receipt__total">
        <dt>Tổng tiền</dt>
        <dd>{formatBookingPrice(ticket.totalAmount)}</dd>
      </dl>
      {(canCancel || showQr) && (
        <div className="ticket-actions booking-ticket__actions">
          {canCancel && cancel && <CancelTicket onCancel={cancel} />}
          {showQr && (
            <button type="button" className="cinema-control" onClick={print}>
              In vé
            </button>
          )}
        </div>
      )}
    </article>
  );
}
