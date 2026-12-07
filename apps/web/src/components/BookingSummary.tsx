import { Fragment, useId } from 'react';
import {
  formatBookingDate,
  formatBookingPrice,
  type BookingMovie,
  type BookingShowtime,
  type SelectedCombo,
} from '../features/booking/preview';

export function BookingSummary({
  movie,
  showtime,
  seatNames,
  seatTotal,
  combos,
  preview = true,
}: {
  movie: Pick<BookingMovie, 'title'>;
  showtime: BookingShowtime;
  seatNames: readonly string[];
  seatTotal: number | null;
  combos: readonly SelectedCombo[];
  preview?: boolean;
}) {
  const titleId = useId();
  return (
    <section className="booking-summary" aria-labelledby={titleId}>
      <h2 id={titleId}>{preview ? 'Tóm tắt xem trước' : 'Tóm tắt ghế đang giữ'}</h2>
      <p className="booking-summary__movie">{movie.title}</p>
      <dl className="booking-summary__details">
        <dt>Ngày chiếu</dt>
        <dd>
          <time dateTime={showtime.date}>{formatBookingDate(showtime.date, true)}</time>
        </dd>
        <dt>Suất chiếu</dt>
        <dd>
          {showtime.time}–{showtime.endTime}
          {showtime.endsNextDay && ' (+1 ngày)'} · {showtime.format}
        </dd>
        <dt>Rạp</dt>
        <dd>{showtime.cinema.name}</dd>
        <dt>Phòng chiếu</dt>
        <dd>{showtime.auditorium.name}</dd>
      </dl>
      <div role="status" aria-atomic="true">
        <dl className="booking-summary__details booking-summary__selection">
          <dt>{preview ? 'Ghế chọn thử' : 'Ghế đang chọn'}</dt>
          <dd>{seatNames.join(', ') || 'Chưa chọn ghế'}</dd>
          {seatNames.length > 0 && (
            <>
              <dt>Tạm tính ghế</dt>
              <dd>{seatTotal === null ? 'Chưa đủ dữ liệu giá' : formatBookingPrice(seatTotal)}</dd>
            </>
          )}
          {combos.map(({ id, name, unitPrice, quantity, subtotal }) => (
            <Fragment key={id}>
              <dt>
                {name} · {id}
              </dt>
              <dd className="booking-summary__combo-price">
                <span>
                  {quantity} × {formatBookingPrice(unitPrice)}
                </span>
                <strong>{formatBookingPrice(subtotal)}</strong>
              </dd>
            </Fragment>
          ))}
        </dl>
      </div>
    </section>
  );
}
