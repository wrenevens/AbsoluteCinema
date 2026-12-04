import { useQuery } from '@tanstack/react-query';
import { Fragment, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  formatBookingDate,
  formatBookingPrice,
  movieShowtimesPath,
  previewCombos,
  selectedComboLines,
  type BookingMovie,
  type ComboQuantities,
  type PreviewShowtime,
  type SelectedCombo,
} from '../features/booking/preview';
import { auditoriumSeatLayout } from '../features/booking/venues';
import { CatalogStatus } from './CatalogStatus';
import { SeatGrid } from './SeatGrid';

function BookingSummary({
  movie,
  showtime,
  combos,
}: {
  movie: BookingMovie;
  showtime: PreviewShowtime;
  combos: readonly SelectedCombo[];
}) {
  const titleId = useId();
  return (
    <section className="booking-summary" aria-labelledby={titleId}>
      <h2 id={titleId}>Tóm tắt vé</h2>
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
          <dt>Ghế đã chọn</dt>
          <dd>Chưa mở chọn ghế</dd>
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

export function SeatSelection({
  movie,
  showtime,
}: {
  movie: BookingMovie;
  showtime: PreviewShowtime;
}) {
  const [comboQuantities, setComboQuantities] = useState<ComboQuantities>({});
  const layout = useQuery(auditoriumSeatLayout(showtime.auditorium.id));
  const combos = selectedComboLines(comboQuantities);
  const comboTotal = combos.reduce((total, { subtotal }) => total + subtotal, 0);

  function changeCombo(id: keyof ComboQuantities, difference: number) {
    setComboQuantities((current) => ({
      ...current,
      [id]: Math.max(0, (current[id] ?? 0) + difference),
    }));
  }

  return (
    <>
      <p className="seat-booking__availability" role="status">
        Core chưa cung cấp tình trạng ghế theo suất chiếu. Sơ đồ này chỉ dùng để xem bố trí phòng.
      </p>
      <div className="seat-booking__layout">
        {layout.isPending && <CatalogStatus message="Đang tải sơ đồ ghế…" />}
        {layout.isError && (
          <CatalogStatus message="Không tải được sơ đồ ghế." retry={() => void layout.refetch()} />
        )}
        {layout.isSuccess && <SeatGrid layout={layout.data} />}
        <div className="seat-booking__sidebar">
          <div className="seat-booking__summary">
            <BookingSummary movie={movie} showtime={showtime} combos={combos} />
            <Link className="seat-booking__change" to={movieShowtimesPath(movie.id, showtime.id)}>
              Đổi suất chiếu
            </Link>
          </div>
          <section className="booking-combos" aria-labelledby="booking-combos-title">
            <h2 id="booking-combos-title">Bắp &amp; nước mẫu</h2>
            <ul className="booking-combos__grid">
              {previewCombos.map(({ id, name, unitPrice }) => {
                const quantity = comboQuantities[id] ?? 0;
                return (
                  <li key={id}>
                    <img src="/images/demo/seats/combo-1.png" alt="" width="153" height="153" />
                    <p className="booking-combos__caption">
                      <strong>{name}</strong>
                      <span>{id}</span>
                      <b>{formatBookingPrice(unitPrice)}</b>
                    </p>
                    <div className="booking-combos__counter">
                      <button
                        type="button"
                        aria-label={`Giảm ${name} (${id})`}
                        disabled={quantity === 0}
                        onClick={() => changeCombo(id, -1)}
                      >
                        −
                      </button>
                      <span aria-live="polite">{quantity}</span>
                      <button
                        type="button"
                        aria-label={`Thêm ${name} (${id})`}
                        onClick={() => changeCombo(id, 1)}
                      >
                        +
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>
      <div className="seat-booking__footer">
        <p className="seat-booking__total" aria-live="polite" aria-atomic="true">
          <span>Tạm tính combo mẫu</span>
          <strong>{formatBookingPrice(comboTotal)}</strong>
        </p>
        <button
          className="cinema-control cinema-control--primary seat-booking__next"
          type="button"
          disabled
        >
          Chưa thể đặt vé
        </button>
      </div>
    </>
  );
}
