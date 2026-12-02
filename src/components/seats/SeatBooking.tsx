import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { movieSeatsPath, movieShowtimesPath, type Movie } from '../../data/movies';
import { createPaymentTicket, paymentResultPath } from '../../data/payment';
import { demoSeats, formatBookingPrice, seatTypes } from '../../data/seats';
import type { Showtime, ShowtimeNavigation } from '../../data/showtimes';
import { recordTicketPurchase } from '../../data/ticket-history';
import { BookingCombos, demoComboPrice } from './BookingCombos';
import { BookingContact } from './BookingContact';
import { BookingSummary } from './BookingSummary';
import { SeatMap } from './SeatMap';

export interface SeatBookingNavigation {
  showtimes?: ShowtimeNavigation;
  draft?: { showtimeId: string; seats: string[]; combos: number[] };
}

export function SeatBooking({
  movie,
  showtime,
  contactStep,
  navigation,
}: {
  movie: Movie;
  showtime: Showtime;
  contactStep: boolean;
  navigation: SeatBookingNavigation | null;
}) {
  const navigate = useNavigate();
  const draft = navigation?.draft?.showtimeId === showtime.id ? navigation.draft : undefined;
  const [selectedIds, setSelectedIds] = useState(() => new Set(draft?.seats));
  const [combos, setCombos] = useState(() => draft?.combos ?? [0, 0, 0, 0]);
  const seats = demoSeats.filter((seat) => !seat.booked && selectedIds.has(seat.id));
  const comboCount = combos.reduce((sum, count) => sum + count, 0);
  const total =
    seats.reduce((sum, seat) => sum + seatTypes[seat.type].price, 0) + comboCount * demoComboPrice;
  const showContact = contactStep && seats.length > 0;
  const seatPath = movieSeatsPath(movie, showtime.id);
  const showtimePath = movieShowtimesPath(movie, showtime.id);

  function toggleSeat(id: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function changeCombo(index: number, difference: number) {
    setCombos((current) =>
      current.map((quantity, position) =>
        position === index ? Math.max(0, quantity + difference) : quantity,
      ),
    );
  }

  function continueBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (seats.length === 0) return;
    if (showContact) {
      const ticket = createPaymentTicket(movie, showtime, seats, total);
      recordTicketPurchase(ticket, movie.age);
      void navigate(paymentResultPath, {
        replace: true,
        state: { ticket },
      });
      return;
    }

    void navigate(`${seatPath}&step=contact`, {
      replace: contactStep,
      state: {
        showtimes: navigation?.showtimes,
        draft: { showtimeId: showtime.id, seats: seats.map(({ id }) => id), combos },
      } satisfies SeatBookingNavigation,
    });
  }

  return (
    <>
      <header className="seat-booking__heading">
        <h1 id="seat-page-title">{showContact ? 'Thông tin đặt vé' : 'Chọn ghế'}</h1>
        <Link
          className="seat-booking__back"
          to={showContact ? seatPath : showtimePath}
          state={showContact ? navigation : navigation?.showtimes}
          replace
        >
          <span aria-hidden="true">←</span> {showContact ? 'Về chọn ghế' : 'Về chọn suất chiếu'}
        </Link>
      </header>
      <form onSubmit={continueBooking}>
        <div className="seat-booking__layout">
          {showContact ? (
            <BookingContact />
          ) : (
            <SeatMap selectedIds={selectedIds} onToggle={toggleSeat} />
          )}
          <div className="seat-booking__sidebar">
            <BookingSummary
              movie={movie}
              showtime={showtime}
              seats={seats}
              comboCount={comboCount}
            />
            {!showContact && <BookingCombos quantities={combos} onChange={changeCombo} />}
          </div>
        </div>
        <div className="seat-booking__footer">
          <p className="seat-booking__total" aria-live="polite" aria-atomic="true">
            <span>Tổng tiền</span>
            <strong>{formatBookingPrice(total)}</strong>
          </p>
          <button
            className="demo-primary seat-booking__next"
            type="submit"
            disabled={!seats.length}
          >
            {showContact ? 'Xác nhận thông tin' : 'Tiếp tục'}
          </button>
        </div>
      </form>
    </>
  );
}
