export function BookingContact() {
  return (
    <fieldset className="booking-contact">
      <legend>Thông tin liên hệ</legend>
      <label>
        Tên
        <input name="name" autoComplete="name" required />
      </label>
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        SĐT
        <input name="phone" type="tel" autoComplete="tel" required />
      </label>
    </fieldset>
  );
}
