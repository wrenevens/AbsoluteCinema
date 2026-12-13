import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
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

const pendingBookingMessage =
  'Suất chiếu này có đơn đang chờ thanh toán. Hãy hoàn tất hoặc hủy đơn trước khi chọn thêm ghế.';

function useHoldCountdown(deadline: number | null, receivedAt: number) {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (deadline === null) return;
    let timeout: number;
    const tick = () => {
      window.clearTimeout(timeout);
      const currentTime = Date.now();
      setNow(currentTime);
      const remaining = deadline - currentTime;
      if (remaining > 0) timeout = window.setTimeout(tick, remaining % 1_000 || 1_000);
    };
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [deadline]);

  return deadline === null
    ? null
    : Math.max(0, Math.ceil((deadline - Math.max(now, receivedAt)) / 1_000));
}

export function LiveSeatSelection({
  layout,
  receivedAt,
}: {
  layout: ShowtimeLayout;
  receivedAt: number;
}) {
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
  const earliestExpiry = selectedSeats.reduce(
    (earliest, { heldUntil }) => (heldUntil ? Math.min(earliest, Date.parse(heldUntil)) : earliest),
    Infinity,
  );
  const nextExpiry = Number.isFinite(earliestExpiry) ? earliestExpiry : null;
  const snapshotTime = Date.parse(layout.serverTime ?? '');
  const serverTime = Number.isFinite(snapshotTime) ? snapshotTime : receivedAt;
  const deadline = nextExpiry === null ? null : receivedAt + nextExpiry - serverTime;
  const remainingSeconds = useHoldCountdown(deadline, receivedAt);
  const hasActiveHold = remainingSeconds !== null && remainingSeconds > 0;
  const reachedDeadline = remainingSeconds === 0;
  const lastExpiry = useRef<number | null>(null);
  const [holdExpired, setHoldExpired] = useState(false);
  const showExpiry = reachedDeadline || (nextExpiry === null && holdExpired);

  useEffect(() => {
    if (nextExpiry !== null) {
      lastExpiry.current = nextExpiry;
      setHoldExpired(false);
    } else if (lastExpiry.current !== null) {
      setHoldExpired(serverTime >= lastExpiry.current);
      lastExpiry.current = null;
    }
  }, [nextExpiry, serverTime]);

  useEffect(() => {
    if (reachedDeadline) {
      void client.invalidateQueries({ queryKey: showtimeSeats(layout.id).queryKey, exact: true });
    }
  }, [client, layout.id, reachedDeadline]);

  const canPay =
    layout.canSelect &&
    hasActiveHold &&
    seatTotal !== null &&
    !hold.pending &&
    !checkout.isPending &&
    profile.isSuccess;

  const holdError = hold.error instanceof ApiError ? hold.error.code : undefined;

  return (
    <>
      <div className="seat-booking__hold-status">
        <p className="seat-booking__availability" role="status">
          {layout.canSelect ? 'Chọn ghế để giữ chỗ tạm thời.' : 'Suất này hiện chưa mở chọn ghế.'}
        </p>
        {hasActiveHold && (
          <p className="seat-booking__timer" role="timer" aria-label="Thời gian giữ ghế còn lại">
            Giữ ghế còn{' '}
            <time dateTime={`PT${remainingSeconds}S`}>
              {String(Math.floor(remainingSeconds / 60)).padStart(2, '0')}:
              {String(remainingSeconds % 60).padStart(2, '0')}
            </time>
          </p>
        )}
        <p role="status" className={showExpiry ? 'seat-booking__hold-expired' : 'cinema-sr-only'}>
          {showExpiry && 'Đã hết thời gian giữ ghế. Vui lòng chọn lại ghế.'}
        </p>
      </div>
      {hold.error && (
        <p role="alert">
          {holdError === 'SEATS_UNAVAILABLE'
            ? 'Ghế vừa được người khác giữ hoặc đặt. Hãy chọn ghế khác.'
            : holdError === 'BOOKING_ALREADY_PENDING'
              ? pendingBookingMessage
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
                  if (!canPay || deadline === null || Date.now() >= deadline) return;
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
              ? 'Thời gian giữ chỗ đã hết hoặc lựa chọn ghế đã thay đổi. Hãy kiểm tra lại ghế.'
              : checkout.error instanceof ApiError &&
                  checkout.error.code === 'BOOKING_ALREADY_PENDING'
                ? pendingBookingMessage
                : 'Không thể tạo đơn. Kiểm tra thông tin và thử lại.'}
          </p>
        )}
      </div>
    </>
  );
}
