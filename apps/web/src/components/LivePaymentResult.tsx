import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { bookingRequest, type LiveBooking } from '../features/booking/live';
import { buildCheckInCode } from '../features/booking/checkInCode';
import { formatBookingPrice } from '../features/booking/preview';
import { PaymentQr } from './PaymentQr';
import { CatalogStatus } from './CatalogStatus';
import '../styles/live-checkout.css';

export function LivePaymentResult({ bookingId }: { bookingId: string }) {
  const [now, setNow] = useState(Date.now());
  const booking = useQuery({
    queryKey: ['booking', bookingId],
    queryFn: () =>
      bookingRequest<LiveBooking>(`/bookings/${bookingId}`, 'GET', undefined, undefined, bookingId),
    refetchInterval: (query) =>
      ['paid', 'checked_in', 'cancelled', 'expired'].includes(query.state.data?.status ?? '')
        ? false
        : 3000,
  });
  const start = useMutation({
    mutationFn: () =>
      bookingRequest<LiveBooking>(
        `/bookings/${bookingId}/payment`,
        'POST',
        {},
        undefined,
        bookingId,
      ),
    onSuccess: () => void booking.refetch(),
  });
  const cancel = useMutation({
    mutationFn: () =>
      bookingRequest(`/bookings/${bookingId}/cancel`, 'POST', {}, undefined, bookingId),
    onSuccess: () => void booking.refetch(),
  });
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (booking.isPending) return <CatalogStatus message="Đang xác minh đơn đặt vé…" />;
  if (booking.isError)
    return (
      <CatalogStatus
        message="Không thể xác minh đơn trong phiên này."
        retry={() => void booking.refetch()}
      />
    );
  const data = booking.data,
    paid = ['paid', 'checked_in'].includes(data.status),
    remaining = Math.max(0, Math.ceil((Date.parse(data.expiresAt) - now) / 1000));
  const closed = ['cancelled', 'expired'].includes(data.status);
  return (
    <section className="catalog-page live-checkout">
      <h1 className="cinema-title">
        {paid
          ? 'Vé của bạn đã sẵn sàng'
          : closed
            ? 'Đơn đặt vé đã kết thúc'
            : 'Thanh toán bằng AP Bank'}
      </h1>
      <div className="checkout-columns">
        <div className="checkout-panel checkout-payment">
          {paid && data.qrToken ? (
            <>
              <PaymentQr
                value={buildCheckInCode(data.showtimeId, data.qrToken)}
                label="Mã QR soát vé"
              />
              <p>Mã QR soát vé · xuất trình tại rạp.</p>
            </>
          ) : data.payment?.qr && !closed && remaining > 0 ? (
            <>
              <PaymentQr
                value={data.payment.qr.bankUrl}
                label="Quét QR để thanh toán qua AP Bank"
              />
              <a
                className="cinema-control cinema-control--primary"
                href={data.payment.qr.bankUrl}
                target="_blank"
                rel="noreferrer"
              >
                Mở AP Bank trên thiết bị này
              </a>
              <p>Người nhận: {data.payment.bank?.recipient ?? 'AbsoluteCinema'}</p>
              <p>Đăng nhập và xác nhận trong AP Bank.</p>
            </>
          ) : !closed && remaining > 0 ? (
            <button
              className="cinema-control cinema-control--primary"
              disabled={start.isPending}
              onClick={() => start.mutate()}
            >
              {start.isPending ? 'Đang tạo mã QR…' : 'Tạo mã QR thanh toán'}
            </button>
          ) : (
            <p>Đã hết thời gian thanh toán. Hệ thống đang xác minh kết quả cuối cùng.</p>
          )}
          {start.isError && (
            <p role="alert">Chưa thể kết nối thanh toán. Bạn có thể thử lại an toàn.</p>
          )}
        </div>
        <div className="checkout-panel">
          <h2>Đơn đặt vé</h2>
          <p>
            Mã đơn <strong>{data.code}</strong>
          </p>
          <p>
            Tổng tiền <strong>{formatBookingPrice(data.totalAmount)}</strong>
          </p>
          <p role="status">
            {paid
              ? 'Đã xác nhận thanh toán'
              : data.status === 'expired'
                ? 'Đã hết hạn'
                : data.status === 'cancelled'
                  ? 'Đã hủy'
                  : data.payment?.cancelRequested
                    ? 'Đang xác minh yêu cầu hủy'
                    : remaining === 0
                      ? 'Đang đối soát kết quả thanh toán'
                      : `Còn ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')} để thanh toán`}
          </p>
          {data.refund && (
            <p>
              Hoàn tiền {formatBookingPrice(data.refund.amount)} ·{' '}
              {data.refund.status === 'refunded' ? 'Đã hoàn' : 'Đang xử lý'}
            </p>
          )}
          {!closed && (
            <button
              className="cinema-control"
              disabled={cancel.isPending || data.payment?.cancelRequested}
              onClick={() => cancel.mutate()}
            >
              {cancel.isPending ? 'Đang yêu cầu hủy…' : 'Yêu cầu hủy đơn'}
            </button>
          )}
          {cancel.isError && (
            <p role="alert">Không thể hủy theo trạng thái hoặc chính sách hiện tại.</p>
          )}
        </div>
      </div>
    </section>
  );
}
