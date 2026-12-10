import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { profileQuery } from '../features/auth/session';
import { useBookingDraft } from '../features/booking/bookingDraftContext';
import { comboSelection, previewCombos } from '../features/booking/combos';
import {
  bookingContactId,
  formatBookingPrice,
  movieShowtimesPath,
  type BookingMovie,
  type PreviewShowtime,
} from '../features/booking/preview';
import { seatPricesQuery } from '../features/booking/pricing';
import { auditoriumSeatLayout, seatLabel, seatLayoutChannel } from '../features/booking/venues';
import { BookingCombos } from './BookingCombos';
import { BookingContact } from './BookingContact';
import { BookingSummary } from './BookingSummary';
import { CatalogStatus } from './CatalogStatus';
import { SeatGrid } from './SeatGrid';
import { SeatPriceList } from './SeatPriceList';

export function SeatSelection({
  movie,
  showtime,
}: {
  movie: BookingMovie;
  showtime: PreviewShowtime;
}) {
  const {
    draft: { seatIds, quantities },
    dispatch,
  } = useBookingDraft();
  const combos = comboSelection(quantities, previewCombos);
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
  const profile = useQuery({ ...profileQuery, enabled: seats.length > 0 });
  const seatNames = seats.map(({ rowNo, colNo }) => seatLabel(rowNo, colNo));
  const seatTotal = seats.every(({ type }) => prices.has(type))
    ? seats.reduce((total, { type }) => total + (prices.get(type) ?? 0), 0)
    : null;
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
            <SeatGrid
              layout={layout.data}
              selection={{
                ids: seatIds,
                onToggle: (seatId) => dispatch({ type: 'seat/toggled', seatId }),
              }}
            />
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
              combos={combos.selected}
            />
            <Link
              className="seat-booking__change"
              to={movieShowtimesPath(movie.id, { preview: true, showtimeId: showtime.id })}
            >
              Đổi suất chiếu
            </Link>
          </div>
          <BookingCombos
            catalog={previewCombos}
            quantities={quantities}
            onChange={(comboId, difference) =>
              dispatch({ type: 'combo/adjusted', comboId, difference })
            }
            preview
          />
          {seats.length > 0 && <BookingContact profile={profile} preview />}
        </div>
      </div>
      <div className="seat-booking__footer">
        <p className="seat-booking__total" aria-live="polite" aria-atomic="true">
          <span>Tạm tính xem trước</span>
          <strong>
            {seatTotal === null
              ? 'Chưa đủ dữ liệu giá'
              : formatBookingPrice(seatTotal + combos.total)}
          </strong>
        </p>
        {seats.length > 0 ? (
          <a
            className="cinema-control cinema-control--primary seat-booking__next"
            href={`#${bookingContactId}`}
          >
            Thông tin nhận vé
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
