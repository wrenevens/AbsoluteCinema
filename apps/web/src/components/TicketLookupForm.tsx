import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { profileQuery } from '../features/auth/session';
import { bookingCodePattern, bookingLookup } from '../features/booking/tickets';
import { ApiError } from '../services/apiClient';
import { BookingTicketView } from './BookingTicketView';
import { CatalogStatus } from './CatalogStatus';

export function TicketLookupForm() {
  const profile = useQuery(profileQuery);
  const [code, setCode] = useState('');
  const [validation, setValidation] = useState('');
  const lookup = useQuery({
    ...bookingLookup(profile.data?.email ?? '', code),
    enabled: Boolean(profile.data && code),
    refetchInterval: (query) => (query.state.data?.ticketStatus === 'valid' ? 30_000 : false),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get('bookingCode')).trim().toUpperCase();
    if (!bookingCodePattern.test(value)) {
      setCode('');
      setValidation('Nhập mã đặt vé gồm 10 ký tự hợp lệ.');
      return;
    }
    setValidation('');
    if (value === code) void lookup.refetch();
    else setCode(value);
  }

  return (
    <>
      <form className="account-page__form" onSubmit={submit}>
        <label>
          Mã đặt vé
          <input
            name="bookingCode"
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={10}
            required
            aria-invalid={Boolean(validation)}
            onChange={() => setValidation('')}
          />
        </label>
        {validation && <p role="alert">{validation}</p>}
        <button
          className="cinema-control cinema-control--primary"
          type="submit"
          disabled={!profile.data || lookup.isFetching}
        >
          {lookup.isFetching ? 'Đang tra cứu…' : 'Tra cứu vé'}
        </button>
      </form>
      {profile.isPending && <CatalogStatus message="Đang kiểm tra tài khoản…" />}
      {profile.isError && (
        <CatalogStatus message="Không tải được tài khoản." retry={() => void profile.refetch()} />
      )}
      {profile.data === null && (
        <p>
          <Link className="auth-page__link" to="/login" state={{ returnTo: '/lookup' }}>
            Đăng nhập
          </Link>{' '}
          bằng tài khoản đã đặt vé để tra cứu.
        </p>
      )}
      {profile.data && !code && <p>Nhập mã đặt vé của tài khoản đang đăng nhập.</p>}
      {profile.data && code && lookup.isError && (
        <CatalogStatus
          message={
            lookup.error instanceof ApiError && lookup.error.status === 404
              ? 'Không tìm thấy vé với mã này trong tài khoản của bạn.'
              : 'Không thể tra cứu vé. Vui lòng thử lại.'
          }
        />
      )}
      {profile.data && lookup.isSuccess && (
        <BookingTicketView ticket={lookup.data} receivedAt={lookup.dataUpdatedAt} />
      )}
    </>
  );
}
