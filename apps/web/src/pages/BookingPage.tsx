import { Link } from 'react-router-dom';
export function BookingPage() {
  return (
    <section className="placeholder-page">
      <p className="eyebrow">BOOKING FLOW</p>
      <h1>Chọn ghế của bạn</h1>
      <p>
        SeatMap, combo bắp nước, thông tin khách hàng và thanh toán sẽ được triển khai theo từng
        bước.
      </p>
      <div className="stepper">
        <span className="active">01 Chọn ghế</span>
        <span>02 Bắp nước</span>
        <span>03 Thanh toán</span>
      </div>
      <Link className="button button-primary" to="/showtimes">
        Quay lại lịch chiếu
      </Link>
    </section>
  );
}
