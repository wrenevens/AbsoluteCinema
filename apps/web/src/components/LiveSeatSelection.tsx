import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { customerBookingsApi } from '../customer/api/bookings';
import type { ShowtimeLayout } from '../customer/api/showtimes';
import { profileQuery } from '../features/auth/session';
import { useBookingDraft } from '../features/booking/bookingDraftContext';
import { bookingCombosQuery, comboSelection } from '../features/booking/combos';
import { formatBookingPrice, movieShowtimesPath } from '../features/booking/preview';
import { useSeatHold } from '../features/booking/seatHold';
import { showtimeSeats, toBookingShowtime } from '../features/booking/showtimes';
import { ticketPath } from '../features/booking/tickets';
import { seatLabel } from '../features/booking/venues';
import { ApiError } from '../services/apiClient';
import { BookingCombos } from './BookingCombos';
import { BookingContact, bookingContactFormId } from './BookingContact';
import { BookingSummary } from './BookingSummary';
import { CatalogStatus } from './CatalogStatus';
import { SeatGrid } from './SeatGrid';

export function LiveSeatSelection({ layout }: { layout: ShowtimeLayout }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const profile = useQuery({ ...profileQuery, enabled: layout.canSelect });
  const checkoutKeys = useRef(new Map<string, string>());
  const checkout = useMutation({
    retry: (failureCount, error) => failureCount < 1 && !(error instanceof ApiError),
    mutationFn: (input: Parameters<typeof customerBookingsApi.checkout>[0]) => {
      const guest = profile.data === null;
      const identity = JSON.stringify([profile.data?.email, input]);
      const key = checkoutKeys.current.get(identity) ?? crypto.randomUUID();
      checkoutKeys.current.set(identity, key);
      return customerBookingsApi.checkout(input, key, guest);
    },
    onSuccess: ({ bookingId }) => void navigate(ticketPath(bookingId)),
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        return client.invalidateQueries({ queryKey: showtimeSeats(layout.id).queryKey });
      }
    },
  });
  const catalogQuery = useQuery({ ...bookingCombosQuery, enabled: layout.canSelect });
  const catalog = catalogQuery.data ?? [];
  const { draft, dispatch } = useBookingDraft();
  const combos = comboSelection(draft.quantities, catalog);
  const hold = useSeatHold(layout.id);
  const selectedSeats = layout.seats.filter(({ status }) => status === 'selected');
  const ids = selectedSeats.map(({ id }) => id);
  const names = selectedSeats.map(({ rowNo, colNo }) => seatLabel(rowNo, colNo));
  const seatTotal = selectedSeats.some(({ price }) => price === null)
    ? null
    : selectedSeats.reduce((total, { price }) => total + (price ?? 0), 0);
  const status = new Map(layout.seats.map((seat) => [seat.id, seat.status]));
  const canPay =
    layout.canSelect &&
    ids.length > 0 &&
    seatTotal !== null &&
    !hold.pending &&
    !checkout.isPending &&
    profile.isSuccess;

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
      {hold.error && (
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
            onToggle: (seatId) => {
              hold.dispatch({ type: 'hold/seatToggled', seatId });
            },
            disabled: hold.pending || checkout.isPending || !layout.canSelect,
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
              disabled={hold.pending || checkout.isPending}
              onClick={() => hold.dispatch({ type: 'hold/cleared' })}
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
                quantities={draft.quantities}
                onChange={(comboId, difference) =>
                  dispatch({ type: 'combo/adjusted', comboId, difference })
                }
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
                onPaymentSubmit={(contact) => {
                  if (!canPay) return;
                  checkout.mutate({
                    ...contact,
                    showtimeId: layout.id,
                    seatIds: ids,
                    combos: combos.selected.map(({ id, quantity }) => ({ comboId: id, quantity })),
                  });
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
          {checkout.isPending ? 'Đang tạo đơn…' : 'Tiếp tục thanh toán'}
        </button>
        {checkout.isError && (
          <p className="seat-booking__payment-notice" role="alert">
            {checkout.error instanceof ApiError && checkout.error.code === 'HOLD_REQUIRED'
              ? 'Thời gian giữ chỗ đã hết. Hãy chọn lại ghế.'
              : 'Không thể tạo đơn. Kiểm tra thông tin và thử lại.'}
          </p>
        )}
      </div>
    </>
  );
}
