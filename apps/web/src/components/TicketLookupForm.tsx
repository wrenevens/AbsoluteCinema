import { useState } from 'react';
import { BookingUnavailable } from './BookingUnavailable';
import { TicketContactFields } from './TicketContactFields';

export function TicketLookupForm() {
  const [checked, setChecked] = useState(false);

  return (
    <form
      className="ticket-lookup-form"
      onChange={() => setChecked(false)}
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
      }}
    >
      <p>Nhập email và số điện thoại đã dùng khi đặt vé.</p>
      <TicketContactFields />
      <button className="cinema-control cinema-control--primary" type="submit">
        Tra cứu vé
      </button>
      {checked && (
        <BookingUnavailable message="Tra cứu vé bằng email và số điện thoại chưa khả dụng." />
      )}
    </form>
  );
}
