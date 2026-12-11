import type { UseQueryResult } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Profile } from '../features/auth/session';
import { paymentResultPath } from '../features/booking/paymentResult';
import { bookingContactId } from '../features/booking/preview';
import { BookingUnavailable } from './BookingUnavailable';
import { CatalogStatus } from './CatalogStatus';
import { TicketContactFields } from './TicketContactFields';

export const bookingContactFormId = 'booking-contact-form';

export function BookingContact({
  profile,
  preview = false,
  onPaymentSubmit,
}: {
  profile: UseQueryResult<Profile | null>;
  preview?: boolean;
  onPaymentSubmit?: (contact: {
    contactName: string;
    contactEmail: string;
    contactPhone: string;
  }) => void;
}) {
  const id = useId();
  const [reviewed, setReviewed] = useState(false);
  const guest = profile.isSuccess && profile.data === null;
  return (
    <section id={bookingContactId} className="booking-summary booking-contact" aria-labelledby={id}>
      <h2 id={id}>Thông tin nhận vé</h2>
      {profile.isPending && <CatalogStatus message="Đang kiểm tra phiên đăng nhập…" />}
      {profile.isError && (
        <CatalogStatus
          message="Không kiểm tra được phiên đăng nhập."
          retry={() => void profile.refetch()}
        />
      )}
      {(profile.data || guest) && (
        <form
          id={preview ? undefined : bookingContactFormId}
          onChange={preview ? () => setReviewed(false) : undefined}
          onSubmit={(event) => {
            event.preventDefault();
            if (preview) setReviewed(true);
            else {
              const fields = new FormData(event.currentTarget);
              onPaymentSubmit?.({
                contactName: String(fields.get('contactName') ?? '').trim(),
                contactEmail: String(fields.get('contactEmail') ?? '').trim(),
                contactPhone: String(fields.get('contactPhone') ?? '').trim(),
              });
            }
          }}
        >
          {preview && profile.data && (
            <dl className="booking-summary__details booking-contact__account">
              <dt>Email tài khoản</dt>
              <dd>{profile.data.email}</dd>
              {profile.data.phoneNumber && (
                <>
                  <dt>Số điện thoại</dt>
                  <dd>{profile.data.phoneNumber}</dd>
                </>
              )}
            </dl>
          )}
          {!preview && (
            <label>
              Họ và tên
              <input
                name="contactName"
                autoComplete="name"
                defaultValue={profile.data?.fullName ?? ''}
                maxLength={100}
                required
              />
            </label>
          )}
          {(!preview || guest) && (
            <TicketContactFields
              email={profile.data?.email ?? ''}
              phone={profile.data?.phoneNumber ?? ''}
            />
          )}
          {preview && guest && (
            <button className="cinema-control cinema-control--primary" type="submit">
              Tiếp tục xem trước
            </button>
          )}
        </form>
      )}
      {preview && (profile.data || (guest && reviewed)) && (
        <BookingUnavailable message="Tạo đơn và thanh toán hiện chưa khả dụng.">
          <Link className="cinema-control" to={`${paymentResultPath}?preview=1`}>
            Xem vé mẫu
          </Link>
        </BookingUnavailable>
      )}
    </section>
  );
}
