import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { customerShowtimesApi, type ShowtimeLayout } from '../customer/api/showtimes';
import { profileQuery } from '../features/auth/session';
import { bookingCombosQuery, useComboSelection } from '../features/booking/combos';
import { formatBookingPrice, movieShowtimesPath } from '../features/booking/preview';
import { showtimeSeats, toBookingShowtime } from '../features/booking/showtimes';
import { seatLabel } from '../features/booking/venues';
import { ApiError } from '../services/apiClient';
import { BookingCombos } from './BookingCombos';
import { BookingContact, bookingContactFormId } from './BookingContact';
import { BookingSummary } from './BookingSummary';
import { CatalogStatus } from './CatalogStatus';
import { SeatGrid } from './SeatGrid';

export function LiveSeatSelection({ layout }: { layout: ShowtimeLayout }) {
  const client = useQueryClient();
  const profile = useQuery({ ...profileQuery, enabled: layout.canSelect });
  const [paymentRequested, setPaymentRequested] = useState(false);
  const catalogQuery = useQuery({ ...bookingCombosQuery, enabled: layout.canSelect });
  const catalog = catalogQuery.data ?? [];
  const combos = useComboSelection(catalog);
  const queryKey = showtimeSeats(layout.id).queryKey;
  const changing = useRef(false);
  const selectedSeats = layout.seats.filter(({ status }) => status === 'selected');
  const ids = selectedSeats.map(({ id }) => id);
  const names = selectedSeats.map(({ rowNo, colNo }) => seatLabel(rowNo, colNo));
  const seatTotal = selectedSeats.some(({ price }) => price === null)
    ? null
    : selectedSeats.reduce((total, { price }) => total + (price ?? 0), 0);
  const status = new Map(layout.seats.map((seat) => [seat.id, seat.status]));
  const hold = useMutation({
    mutationFn: async (seatIds: string[]) => {
      await client.cancelQueries({ queryKey });
      return customerShowtimesApi.setHold(layout.id, seatIds);
    },
    onSuccess: async (fresh) => {
      await client.cancelQueries({ queryKey });
      client.setQueryData(queryKey, fresh);
    },
    onError: () => client.invalidateQueries({ queryKey }),
  });
  const canPay =
    layout.canSelect &&
    ids.length > 0 &&
    seatTotal !== null &&
    !hold.isPending &&
    profile.isSuccess;

  async function change(seatIds: string[]) {
    if (changing.current) return;
    changing.current = true;
    setPaymentRequested(false);
    try {
      await hold.mutateAsync(seatIds);
    } catch {
      // The seat map shows the error alongside refreshed availability.
    } finally {
      changing.current = false;
    }
  }

  function toggleSeat(id: string) {
    if (status.get(id) === 'selected') void change(ids.filter((selected) => selected !== id));
    else if (status.get(id) === 'available') void change([...ids, id]);
  }

  const nextExpiry = selectedSeats.reduce(
    (earliest, { heldUntil }) =>
      heldUntil && (!earliest || heldUntil < earliest) ? heldUntil : earliest,
    '',
  );
  const holdError = hold.error instanceof ApiError ? hold.error.code : undefined;

  return (
    <>
      <p className="seat-booking__availability" role="status">
        {layout.canSelect ? 'Chọn ghế để giữ chỗ tạm thời.' : 'Suất này hiện chưa mở chọn ghế.'}
      </p>
      {hold.isError && (
        <p role="alert">
          {holdError === 'SEATS_UNAVAILABLE'
            ? 'Ghế vừa được người khác giữ hoặc đặt. Hãy chọn ghế khác.'
            : holdError === 'VALIDATION_ERROR' && ids.length === 8
              ? 'Có thể giữ tối đa 8 ghế mỗi suất.'
              : 'Không thể cập nhật ghế. Vui lòng thử lại.'}
        </p>
      )}
      <div className="seat-booking__layout">
        <SeatGrid
          layout={layout}
          status={status}
          selection={{
            ids,
            onToggle: toggleSeat,
            disabled: hold.isPending || !layout.canSelect,
          }}
        />
        <div className="seat-booking__sidebar">
          <BookingSummary
            movie={{ title: layout.movieTitle }}
            showtime={toBookingShowtime(layout)}
            seatNames={names}
            seatTotal={seatTotal}
            combos={combos.selected}
            preview={false}
          />
          {nextExpiry && (
            <p>
              Giữ đến{' '}
              <time dateTime={nextExpiry}>
                {new Intl.DateTimeFormat('vi-VN', {
                  timeStyle: 'medium',
                  timeZone: 'Asia/Ho_Chi_Minh',
                }).format(new Date(nextExpiry))}
              </time>
            </p>
          )}
          {ids.length > 0 && (
            <button
              type="button"
              className="cinema-control"
              disabled={hold.isPending}
              onClick={() => void change([])}
            >
              Bỏ chọn tất cả
            </button>
          )}
          <Link
            className="seat-booking__change"
            to={movieShowtimesPath(layout.movieId, { showtimeId: layout.id })}
          >
            Đổi suất chiếu
          </Link>
          {layout.canSelect && (
            <>
              <BookingCombos
                catalog={catalog}
                quantities={combos.quantities}
                onChange={combos.changeQuantity}
              >
                {catalogQuery.isPending && <CatalogStatus message="Đang tải combo…" />}
                {catalogQuery.isError && (
                  <CatalogStatus
                    message="Không tải được combo."
                    retry={() => void catalogQuery.refetch()}
                  />
                )}
                {catalogQuery.isSuccess && catalog.length === 0 && (
                  <CatalogStatus message="Hiện chưa có combo." />
                )}
              </BookingCombos>
              <BookingContact
                profile={profile}
                onPaymentSubmit={() => {
                  if (canPay) setPaymentRequested(true);
                }}
              />
            </>
          )}
        </div>
      </div>
      <div className="seat-booking__footer">
        <p className="seat-booking__total" aria-live="polite" aria-atomic="true">
          <span>Tạm tính · {ids.length} ghế</span>
          <strong>
            {seatTotal === null
              ? 'Chưa đủ dữ liệu giá'
              : formatBookingPrice(seatTotal + combos.total)}
          </strong>
        </p>
        <button
          className="cinema-control cinema-control--primary seat-booking__next"
          type="submit"
          form={bookingContactFormId}
          disabled={!canPay}
        >
          Thanh toán
        </button>
        {paymentRequested && canPay && (
          <p className="seat-booking__payment-notice" role="status">
            Thanh toán đang chờ tích hợp.
          </p>
        )}
      </div>
    </>
  );
}
