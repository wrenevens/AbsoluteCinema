import { useMutation, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { useRef, useState } from 'react';
import {
  customerBookingsApi,
  type BookingTicket,
  type PublicBookingTicket,
} from '../customer/api/bookings';
import { withAccessToken } from '../features/auth/session';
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
import { formatDate, formatTime } from '../lib/format';
import { ApiError, isResourceNotFound } from '../services/apiClient';
import { MoviePoster } from './MoviePoster';
import { BookingCode } from './PaymentSuccess';
import { Button } from './ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './ui/dialog';
import '../styles/payment-result.css';

function CancelTicket({ onCancel }: { onCancel: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const submitting = useRef(false);
  const cancel = useMutation({
    mutationFn: onCancel,
    onSuccess: () => {
      setOpen(false);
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
    <Dialog
      open={open}
      onOpenChange={(nextOpen: boolean) => {
        if (submitting.current) return;
        if (nextOpen) cancel.reset();
        setOpen(nextOpen);
      }}
    >
      <DialogTrigger asChild>
        <button className="cinema-control" type="button" disabled={cancel.isSuccess}>
          {cancel.isSuccess ? 'Đã hủy vé' : 'Hủy vé'}
        </button>
      </DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Hủy đặt vé?</DialogTitle>
          <DialogDescription>Ghế sẽ được trả lại cho suất chiếu.</DialogDescription>
        </DialogHeader>
        {cancel.isError && (
          <p role="alert">
            {cancel.error instanceof ApiError && cancel.error.status === 409
              ? 'Đơn này hiện không đủ điều kiện hủy.'
              : isResourceNotFound(cancel.error)
                ? bookingLookupNotFound
                : cancel.error instanceof ApiError && cancel.error.status === 429
                  ? 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.'
                  : 'Không thể hủy vé. Vui lòng thử lại.'}
          </p>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" type="button" disabled={cancel.isPending}>
              Quay lại
            </Button>
          </DialogClose>
          <Button
            variant="destructive"
            type="button"
            disabled={cancel.isPending || cancel.isSuccess}
            onClick={() => void confirm()}
          >
            {cancel.isPending ? 'Đang hủy…' : 'Xác nhận hủy'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CopyQrImage({ value }: { value: string }) {
  const [feedback, setFeedback] = useState('');

  async function copy() {
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
        throw new Error('Clipboard images are unavailable.');
      }
      const image = import('qrcode')
        .then(({ toCanvas }) =>
          toCanvas(value, { width: 420, margin: 4, errorCorrectionLevel: 'M' }),
        )
        .then(
          (canvas) =>
            new Promise<Blob>((resolve, reject) => {
              canvas.toBlob((blob) => {
                if (blob) resolve(blob);
                else reject(new Error('Cannot create the QR image.'));
              }, 'image/png');
            }),
        );
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': image })]);
      setFeedback('Đã sao chép ảnh QR.');
    } catch {
      setFeedback('Không sao chép được ảnh. Bạn có thể chụp riêng mã QR để dán.');
    }
  }

  return (
    <>
      <button className="cinema-control" type="button" onClick={() => void copy()}>
        Sao chép ảnh QR
      </button>
      <p role="status">{feedback}</p>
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
  const bookingCode = ticket.paymentStatus === 'paid' ? ticket.bookingCode : null;
  const qrText =
    bookingCode && status === 'valid' ? ticketQrText({ ...ticket, bookingCode }) : null;
  const canCopyQr = 'qrToken' in ticket && ticket.qrToken && ticket.showtimeId;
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
  const day = formatDate(ticket.startsAt);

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
      {bookingCode && <BookingCode key={bookingCode} code={bookingCode} />}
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
            <time dateTime={ticket.startsAt}>{formatTime(ticket.startsAt)}</time>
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
          <dd>
            <span role="status">{ticketLabels[status]}</span>
          </dd>
        </div>
        {ticket.refundStatus && (
          <div>
            <dt>Hoàn tiền</dt>
            <dd>{ticket.refundStatus === 'refunded' ? 'Đã hoàn tiền' : 'Đang chờ hoàn tiền'}</dd>
          </div>
        )}
      </dl>
      {qrText && (
        <figure className="booking-ticket__qr">
          <QRCodeSVG
            value={qrText}
            size={220}
            level="M"
            marginSize={4}
            title={`Mã QR vé ${bookingCode}`}
          />
          <figcaption>
            <code>{bookingCode}</code>
          </figcaption>
        </figure>
      )}
      <dl className="payment-receipt__total">
        <dt>Tổng tiền</dt>
        <dd>{formatBookingPrice(ticket.totalAmount)}</dd>
      </dl>
      {(canCancel || qrText) && (
        <div className="ticket-actions booking-ticket__actions">
          {canCancel && cancel && <CancelTicket onCancel={cancel} />}
          {qrText && canCopyQr && <CopyQrImage value={qrText} />}
          {qrText && (
            <button type="button" className="cinema-control" onClick={print}>
              In vé
            </button>
          )}
        </div>
      )}
    </article>
  );
}
