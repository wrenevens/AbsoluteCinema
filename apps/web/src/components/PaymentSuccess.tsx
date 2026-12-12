import { Check } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatReceiptShowtime, type PaymentReceipt } from '../features/booking/paymentResult';
import { formatBookingPrice } from '../features/booking/preview';
import { MoviePoster } from './MoviePoster';
import '../styles/payment-result.css';

export function BookingCode({ code }: { code: string }) {
  const codeElement = useRef<HTMLElement>(null);
  const [message, setMessage] = useState('');

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setMessage('Đã sao chép mã vé.');
    } catch {
      const selection = window.getSelection();
      if (selection && codeElement.current) selection.selectAllChildren(codeElement.current);
      setMessage('Bạn có thể chọn và sao chép mã vé bằng trình duyệt.');
    }
  }

  return (
    <div className="payment-receipt__code">
      <div>
        <p>Mã đặt vé</p>
        <code ref={codeElement}>{code}</code>
      </div>
      <button className="cinema-control" type="button" onClick={() => void copy()}>
        Sao chép mã vé
      </button>
      <p className="payment-receipt__feedback" role="status">
        {message}
      </p>
    </div>
  );
}

export function PaymentSuccess({
  receipt,
  preview = false,
}: {
  receipt: PaymentReceipt;
  preview?: boolean;
}) {
  const titleId = useId();
  const posterUrl = receipt.posterUrl?.trim();
  return (
    <section
      className="catalog-page payment-result"
      aria-labelledby={titleId}
      data-with-poster={Boolean(posterUrl) || undefined}
    >
      <header className="payment-result__status">
        {!preview && (
          <span className="payment-result__check">
            <Check size={24} aria-hidden="true" />
          </span>
        )}
        <div>
          <h1 className="cinema-title" id={titleId}>
            {preview ? 'Vé mẫu' : 'Thanh toán thành công'}
          </h1>
          {preview && (
            <p>Bản xem trước thông tin vé. Mã QR được cấp khi Core xác nhận thanh toán.</p>
          )}
        </div>
      </header>

      <div className="payment-result__layout">
        {posterUrl && (
          <div className="payment-result__movie">
            <h2>{receipt.movieTitle}</h2>
            <div className="payment-result__poster">
              <MoviePoster url={posterUrl} alt={`Poster phim ${receipt.movieTitle}`} />
            </div>
          </div>
        )}
        <article className="payment-receipt" aria-label="Thông tin vé">
          <div className="payment-receipt__venue">
            <h2>{posterUrl ? receipt.cinemaName : receipt.movieTitle}</h2>
            <p>
              {posterUrl
                ? receipt.auditoriumName
                : `${receipt.cinemaName} · ${receipt.auditoriumName}`}
            </p>
          </div>
          <BookingCode key={receipt.bookingCode} code={receipt.bookingCode} />
          <dl className="payment-receipt__details">
            <div>
              <dt>Suất chiếu</dt>
              <dd>
                <time dateTime={receipt.startsAt}>{formatReceiptShowtime(receipt.startsAt)}</time>
              </dd>
            </div>
            <div>
              <dt>Ghế</dt>
              <dd>{receipt.seats.join(', ')}</dd>
            </div>
          </dl>
          <dl className="payment-receipt__total">
            <dt>{preview ? 'Số tiền minh họa' : 'Đã thanh toán'}</dt>
            <dd>{formatBookingPrice(receipt.totalAmount)}</dd>
          </dl>
        </article>
      </div>
      <div className="ticket-actions payment-result__home">
        {preview && (
          <Link className="cinema-control cinema-control--primary" to="/lookup">
            Tra cứu vé
          </Link>
        )}
        <Link className={`cinema-control${preview ? '' : ' cinema-control--primary'}`} to="/">
          Về trang chủ
        </Link>
      </div>
    </section>
  );
}
