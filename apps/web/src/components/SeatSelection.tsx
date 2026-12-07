import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  bookingContactId,
  formatBookingPrice,
  movieShowtimesPath,
  selectedComboLines,
  type BookingMovie,
  type ComboQuantities,
  type PreviewShowtime,
} from '../features/booking/preview';
import { seatPricesQuery } from '../features/booking/pricing';
import { auditoriumSeatLayout, seatLabel, seatLayoutChannel } from '../features/booking/venues';
import { BookingContactPreview } from './BookingContactPreview';
import { BookingSummary } from './BookingSummary';
import { CatalogStatus } from './CatalogStatus';
import { PreviewCombos } from './PreviewCombos';
import { SeatGrid } from './SeatGrid';
import { SeatPriceList } from './SeatPriceList';

export function SeatSelection({
  movie,
  showtime,
}: {
  movie: BookingMovie;
  showtime: PreviewShowtime;
}) {
  const [seatIds, setSeatIds] = useState<string[]>([]);
  const [comboQuantities, setComboQuantities] = useState<ComboQuantities>({});
  const auditoriumId = showtime.auditorium.id;
  const queryClient = useQueryClient();
  const layout = useQuery(auditoriumSeatLayout(auditoriumId));

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(seatLayoutChannel);
    channel.onmessage = ({ data }) => {
      if (data === auditoriumId) {
        void queryClient.invalidateQueries({
          queryKey: auditoriumSeatLayout(auditoriumId).queryKey,
          exact: true,
        });
      }
    };
    return () => channel.close();
  }, [auditoriumId, queryClient]);
  const priceQuery = useQuery(seatPricesQuery);
  const prices = new Map(
    priceQuery.data
      ?.filter(({ format }) => format === showtime.format)
      .map(({ seatType, price }) => [seatType, price]),
  );
  const seats = layout.data?.seats.filter(({ id }) => seatIds.includes(id)) ?? [];
  const seatNames = seats.map(({ rowNo, colNo }) => seatLabel(rowNo, colNo));
  const seatTotal = seats.every(({ type }) => prices.has(type))
    ? seats.reduce((total, { type }) => total + (prices.get(type) ?? 0), 0)
    : null;
  const combos = selectedComboLines(comboQuantities);
  const comboTotal = combos.reduce((total, { subtotal }) => total + subtotal, 0);

  function toggleSeat(id: string) {
    setSeatIds((current) =>
      current.includes(id) ? current.filter((seat) => seat !== id) : [...current, id],
    );
  }

  function changeCombo(id: keyof ComboQuantities, difference: number) {
    setComboQuantities((current) => ({
      ...current,
      [id]: Math.max(0, (current[id] ?? 0) + difference),
    }));
  }

  return (
    <>
      <p className="seat-booking__availability" role="status">
        Chọn thử trên sơ đồ phòng. Tình trạng ghế trực tiếp và giữ ghế chưa khả dụng.
      </p>
      <div className="seat-booking__layout">
        <div className="seat-booking__sidebar">
          {layout.isPending && <CatalogStatus message="Đang tải sơ đồ ghế…" />}
          {layout.isError && (
            <CatalogStatus
              message="Không tải được sơ đồ ghế."
              retry={() => void layout.refetch()}
            />
          )}
          {layout.isSuccess && (
            <SeatGrid layout={layout.data} selection={{ ids: seatIds, onToggle: toggleSeat }} />
          )}
          <SeatPriceList format={showtime.format} prices={prices} />
        </div>
        <div className="seat-booking__sidebar">
          <div className="seat-booking__summary">
            <BookingSummary
              movie={movie}
              showtime={showtime}
              seatNames={seatNames}
              seatTotal={seatTotal}
              combos={combos}
            />
            <Link
              className="seat-booking__change"
              to={movieShowtimesPath(movie.id, { preview: true, showtimeId: showtime.id })}
            >
              Đổi suất chiếu
            </Link>
          </div>
          <PreviewCombos quantities={comboQuantities} onChange={changeCombo} />
          {seats.length > 0 && <BookingContactPreview />}
        </div>
      </div>
      <div className="seat-booking__footer">
        <p className="seat-booking__total" aria-live="polite" aria-atomic="true">
          <span>Tạm tính xem trước</span>
          <strong>
            {seatTotal === null
              ? 'Chưa đủ dữ liệu giá'
              : formatBookingPrice(seatTotal + comboTotal)}
          </strong>
        </p>
        {seats.length > 0 ? (
          <a
            className="cinema-control cinema-control--primary seat-booking__next"
            href={`#${bookingContactId}`}
          >
            Nhập thông tin nhận vé
          </a>
        ) : (
          <button
            className="cinema-control cinema-control--primary seat-booking__next"
            type="button"
            disabled
          >
            Chọn ghế để tiếp tục
          </button>
        )}
      </div>
    </>
  );
}
