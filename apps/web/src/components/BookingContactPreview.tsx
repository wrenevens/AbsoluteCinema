import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { profileQuery } from '../features/auth/session';
import { paymentResultPath } from '../features/booking/paymentResult';
import { bookingContactId } from '../features/booking/preview';
import { BookingUnavailable } from './BookingUnavailable';
import { TicketContactFields } from './TicketContactFields';

export function BookingContactPreview() {
  const id = useId();
  const profile = useQuery(profileQuery);
  const [name, setName] = useState<string>();
  const [reviewed, setReviewed] = useState(false);
  return (
    <section id={bookingContactId} className="booking-summary booking-contact" aria-labelledby={id}>
      <h2 id={id}>Thông tin liên hệ</h2>
      <p>Khách có thể đặt vé bằng email và số điện thoại. Đây là bước xem trước.</p>
      <form
        onChange={() => setReviewed(false)}
        onSubmit={(event) => {
          event.preventDefault();
          setReviewed(true);
        }}
      >
        <label>
          Họ và tên
          <input
            name="contactName"
            autoComplete="name"
            value={name ?? profile.data?.fullName ?? ''}
            onChange={(event) => setName(event.target.value)}
            maxLength={100}
          />
        </label>
        <TicketContactFields
          email={profile.data?.email}
          phone={profile.data?.phoneNumber ?? undefined}
        />
        <button className="cinema-control cinema-control--primary" type="submit">
          Tiếp tục xem trước
        </button>
      </form>
      {reviewed && (
        <BookingUnavailable message="Thông tin liên hệ hợp lệ. Tạo đơn và thanh toán hiện chưa khả dụng.">
          <Link className="cinema-control" to={`${paymentResultPath}?preview=1`}>
            Xem vé mẫu
          </Link>
        </BookingUnavailable>
      )}
    </section>
  );
}
