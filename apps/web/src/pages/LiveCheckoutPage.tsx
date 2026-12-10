import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { readCoreData } from '../customer/api/core';
import {
  bookingRequest,
  type LiveBooking,
  type Seat,
  type Showtime,
} from '../features/booking/live';
import { seatLabel } from '../features/booking/venues';
import { ApiError } from '../services/apiClient';
import { CatalogStatus } from '../components/CatalogStatus';
import { formatBookingPrice } from '../features/booking/preview';
import '../styles/live-checkout.css';

export function LiveCheckoutPage() {
  const { showtimeId = '' } = useParams(),
    navigate = useNavigate();
  const [selected, setSelected] = useState<string[]>([]),
    [checkoutKey, setCheckoutKey] = useState(() => crypto.randomUUID());
  const [requestInput, setRequestInput] = useState<{
    showtimeId: string;
    seatIds: string[];
    combos: { comboId: string; quantity: number }[];
    contactName: string;
    contactEmail: string;
  }>();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const show = useQuery({
    queryKey: ['showtime', showtimeId],
    queryFn: ({ signal }) => readCoreData<Showtime>(`/showtimes/${showtimeId}`, { signal }),
  });
  const layout = useQuery({
    queryKey: ['live-seats', showtimeId],
    queryFn: ({ signal }) =>
      readCoreData<{ seats: Seat[] }>(`/showtimes/${showtimeId}/seats`, { signal }),
    refetchInterval: 5000,
  });
  const combos = useQuery({
    queryKey: ['live-combos'],
    queryFn: () => readCoreData<{ id: string; name: string; price: number }[]>('/combos?limit=100'),
  });
  const prices = useQuery({
    queryKey: ['live-prices'],
    queryFn: () =>
      readCoreData<{ seatType: string; format: string; price: number }[]>('/seat-prices'),
  });
  const title = useQuery({
    queryKey: ['checkout-movie', show.data?.movieId],
    enabled: !!show.data,
    queryFn: () => readCoreData<{ title: string }>(`/movies/${show.data!.movieId}`),
  });
  const checkout = useMutation({
    mutationFn: async (input: NonNullable<typeof requestInput>) => {
      // Retrying an ambiguous checkout reuses its input and idempotency key.
      if (!requestInput)
        await bookingRequest(`/showtimes/${showtimeId}/hold`, 'PUT', { seatIds: input.seatIds });
      try {
        return await bookingRequest<LiveBooking>('/bookings', 'POST', input, checkoutKey);
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== 'HOLD_REQUIRED') throw error;
        await bookingRequest(`/showtimes/${showtimeId}/hold`, 'PUT', { seatIds: input.seatIds });
        return bookingRequest<LiveBooking>('/bookings', 'POST', input, checkoutKey);
      }
    },
    onSuccess: (booking) => {
      navigate(`/booking/result?bookingId=${encodeURIComponent(booking.bookingId)}`);
    },
  });
  useEffect(() => {
    setSelected([]);
    setRequestInput(undefined);
    setCheckoutKey(crypto.randomUUID());
  }, [showtimeId]);
  if (show.isPending || layout.isPending) return <CatalogStatus message="Đang tải phòng chiếu…" />;
  if (show.isError || layout.isError)
    return (
      <CatalogStatus
        message="Không tải được suất chiếu."
        retry={() => {
          void show.refetch();
          void layout.refetch();
        }}
      />
    );
  const rows = [...new Set(layout.data.seats.map((s) => s.rowNo))].sort((a, b) => a - b);
  const total =
    layout.data.seats
      .filter((s) => selected.includes(s.seatId))
      .reduce(
        (sum, s) =>
          sum +
          (prices.data?.find((p) => p.format === show.data.format && p.seatType === s.type)
            ?.price ?? 0),
        0,
      ) + (combos.data ?? []).reduce((sum, c) => sum + c.price * (quantities[c.id] ?? 0), 0);
  return (
    <section className="catalog-page live-checkout">
      <Link to={`/movie/${show.data.movieId}/showtimes`}>‹ Đổi suất chiếu</Link>
      <h1 className="cinema-title">{title.data?.title ?? 'Đặt vé xem phim'}</h1>
      <p>
        {new Date(show.data.startsAt).toLocaleString('vi-VN')} · {show.data.format}
      </p>
      <div className="checkout-columns">
        <div className="checkout-panel">
          <p className="checkout-screen">MÀN HÌNH</p>
          <div className="checkout-seats" aria-label="Chọn ghế">
            {rows.map((row) => (
              <div className="checkout-row" key={row}>
                {layout.data.seats
                  .filter((s) => s.rowNo === row)
                  .map((seat) => (
                    <button
                      type="button"
                      key={seat.seatId}
                      aria-pressed={selected.includes(seat.seatId)}
                      disabled={
                        !!requestInput ||
                        seat.status !== 'available' ||
                        (selected.length >= 8 && !selected.includes(seat.seatId))
                      }
                      title={`${seatLabel(seat.rowNo, seat.colNo)} · ${seat.type} · ${seat.status}`}
                      onClick={() =>
                        setSelected((current) =>
                          current.includes(seat.seatId)
                            ? current.filter((id) => id !== seat.seatId)
                            : [...current, seat.seatId],
                        )
                      }
                    >
                      {seatLabel(seat.rowNo, seat.colNo)}
                    </button>
                  ))}
              </div>
            ))}
          </div>
          <p>Ghế đang giữ hoặc đã bán sẽ không thể chọn.</p>
        </div>
        <form
          className="checkout-panel"
          onSubmit={(event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            const input = requestInput ?? {
              showtimeId,
              seatIds: selected,
              combos: Object.entries(quantities)
                .filter(([, quantity]) => quantity > 0)
                .map(([comboId, quantity]) => ({ comboId, quantity })),
              contactName: String(fields.get('contactName')),
              contactEmail: String(fields.get('contactEmail')),
            };
            setRequestInput(input);
            checkout.mutate(input);
          }}
        >
          <h2>Thông tin nhận vé</h2>
          <label>
            Họ tên
            <input
              name="contactName"
              autoComplete="name"
              required
              minLength={1}
              maxLength={100}
              disabled={!!requestInput}
            />
          </label>
          <label>
            Email
            <input
              name="contactEmail"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              disabled={!!requestInput}
            />
          </label>
          {!!combos.data?.length && (
            <fieldset disabled={!!requestInput}>
              <legend>Đồ ăn và thức uống</legend>
              {combos.data.map((combo) => (
                <label className="checkout-combo" key={combo.id}>
                  {combo.name} · {formatBookingPrice(combo.price)}
                  <input
                    aria-label={`Số lượng ${combo.name}`}
                    type="number"
                    min={0}
                    max={20}
                    value={quantities[combo.id] ?? 0}
                    onChange={(event) =>
                      setQuantities((current) => ({
                        ...current,
                        [combo.id]: Math.max(0, Math.min(20, Number(event.target.value) || 0)),
                      }))
                    }
                  />
                </label>
              ))}
            </fieldset>
          )}
          <p>
            {selected.length} ghế · Tạm tính <strong>{formatBookingPrice(total)}</strong>
          </p>
          <p>Giá cuối cùng được xác nhận khi tạo đơn. Bạn có tối đa 5 phút để thanh toán.</p>
          {checkout.isError && (
            <p role="alert">
              {checkout.error instanceof ApiError
                ? `Chưa thể tạo đơn (${checkout.error.code ?? checkout.error.status}).`
                : 'Mất kết nối. Hãy thử lại với cùng thông tin.'}
            </p>
          )}
          <button
            className="cinema-control cinema-control--primary"
            disabled={!selected.length || checkout.isPending || prices.isError || prices.isPending}
          >
            {checkout.isPending
              ? 'Đang giữ ghế…'
              : requestInput
                ? 'Thử lại đơn này'
                : 'Tiếp tục thanh toán QR'}
          </button>
          {requestInput && checkout.isError && (
            <button
              className="cinema-control"
              type="button"
              onClick={() => {
                setRequestInput(undefined);
                setCheckoutKey(crypto.randomUUID());
                checkout.reset();
              }}
            >
              Chọn lại thông tin
            </button>
          )}
        </form>
      </div>
    </section>
  );
}
