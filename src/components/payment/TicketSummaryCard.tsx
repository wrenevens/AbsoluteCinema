import {
  formatTicketDate,
  formatTicketTime,
  getTicketCinemaAddress,
  type PaymentTicket,
} from '../../data/payment';
import { formatBookingPrice } from '../../data/seats';
import { BookingCodeBox } from './BookingCodeBox';

export function TicketSummaryCard({ ticket, qrImage }: { ticket: PaymentTicket; qrImage: string }) {
  const { showtime, seats, code, total } = ticket;
  const address = getTicketCinemaAddress(showtime.cinema);

  return (
    <section className="ticket-card" aria-label="Thông tin vé điện tử">
      <div className="ticket-card__top">
        <BookingCodeBox code={code} qrImage={qrImage} />
        <div className="ticket-card__time">
          <h2>Thời gian</h2>
          <p>{formatTicketTime(showtime)}</p>
          <time dateTime={showtime.date}>{formatTicketDate(showtime.date)}</time>
        </div>
      </div>
      <dl className="ticket-card__stats">
        <div>
          <dt>Phòng</dt>
          <dd>{showtime.room.replace(/^Phòng\s+/, '')}</dd>
        </div>
        <div>
          <dt>Số vé</dt>
          <dd>{seats.length}</dd>
        </div>
        <div>
          <dt>Ghế</dt>
          <dd>{seats.join(', ')}</dd>
        </div>
      </dl>
      <div className="ticket-card__bottom">
        <div>
          <h2>{showtime.cinema}</h2>
          {address && <p>{address}</p>}
        </div>
        <dl className="ticket-card__total">
          <dt>Tổng tiền</dt>
          <dd>{formatBookingPrice(total)}</dd>
        </dl>
      </div>
    </section>
  );
}
