# Bàn giao backend local cho frontend

Swagger Core ở `http://localhost:3000/api-docs`. Mọi endpoint bên dưới dùng tiền tố
`/api/v1`. Chạy riêng backend bằng `docker compose up -d --build --wait core`. Hộp thư demo
Mailpit ở `http://localhost:8025`.

## Luồng khách hàng

- Sau khi giữ ghế, gọi `POST /bookings` với danh sách ghế, combo, tên, email và số điện thoại.
  Gửi `Idempotency-Key` dạng UUID và giữ nguyên khóa khi gửi lại cùng yêu cầu. Giữ
  `X-Booking-Session` nhất quán từ lúc chọn ghế đến lúc đọc đơn của khách vãng lai.
- Gọi `POST /bookings/:bookingId/payment` cho demo local, sau đó đọc lại
  `GET /bookings/:bookingId` và hiển thị kết quả. Core xác nhận trạng thái thanh toán.
  Notification tự gửi thư khi đơn hợp lệ đã thanh toán.
- Màn hình vé của chủ đơn có thể mã hóa trực tiếp trường `qrToken` thành QR để dùng
  khi soát vé. Bản xem trước và kết quả tra cứu công khai tiếp tục dùng dữ liệu hiện có.
- App Payment Vercel chưa tích hợp. Cần API contract cho luồng tạo/hoàn giao dịch hoặc
  callback nếu app sử dụng trang chuyển hướng.

## Quản trị và vận hành

| Màn hình | API để nối |
| --- | --- |
| Báo cáo | `GET /reports/analytics`. Nối `analytics.query` với `data.totals` và các nhóm. Dùng `meta.pagination` cho danh sách `records`. |
| Đơn đặt vé | `GET /admin/bookings`, `GET /admin/bookings/:bookingId` và `POST /admin/bookings/:bookingId/cancel`. Admin có thể hủy theo chính sách. Manager chỉ có quyền đọc trong phạm vi rạp. |
| Suất chiếu | Portal HTTP đã nối danh sách, lịch theo rạp, tạo, sửa và chuyển trạng thái qua `GET/POST /cinemas/:cinemaId/showtimes`, `PUT /cinemas/:cinemaId/showtimes/:showtimeId` và `PATCH .../status`. Số ghế bán theo từng suất chưa có trong DTO này. |
| Danh sách khán giả và soát vé | `GET /cinemas/:cinemaId/showtimes/:showtimeId/attendees`, rồi `POST /cinemas/:cinemaId/showtimes/:showtimeId/check-in` với `{ qrToken }`. |
| Sơ đồ ghế | `GET/PUT /auditoriums/:auditoriumId/seats/layout`. |
| Combo | `GET/POST /combos` và `PATCH/DELETE /combos/:comboId`. |
| Tài khoản | `GET /users`, `GET /users/:userId`, `PUT /users/:userId/role`, `POST /users/:userId/lock` và `POST /users/:userId/unlock`. |

Portal dùng phiên đăng nhập Core cho admin, manager và staff. Manager lập lịch
trong phạm vi rạp được phân công. Staff chọn suất đang mở bán hoặc đang chiếu
trong màn hình soát vé của rạp mình. Màn hình danh sách khán giả, đơn đặt vé và
báo cáo đang chờ nối API. API dùng trạng thái `on_sale` và `checked_in`.

Báo cáo nhóm theo **ngày chiếu** tại Việt Nam. `tickets` đếm ghế đã phát hành, `sold`
đếm ghế thanh toán còn hiệu lực, `revenue` trừ tiền đã hoàn. Dùng các tổng do Core trả
để dựng KPI, kể cả khi danh sách chi tiết đang phân trang.

## Kiểm tra backend

- `npm test` và `npm run typecheck`.
- `npm exec -- tsx services/core/tests/local-operations.postgres.integration.ts` trên
  PostgreSQL local đã migrate và có demo data. Kịch bản kiểm tra quyền theo rạp, báo
  cáo, hủy vé, danh sách khán giả, retry email và check-in trong transaction rollback.
- Mua một đơn bằng Payment mock, kiểm tra thư QR ở Mailpit rồi đưa đúng mã vào API
  check-in. SMTP có thể chấp nhận lại thư nếu kết nối đứt sau khi nhận, nên Notification
  dùng `Message-ID` ổn định theo đơn và Core lưu thời điểm gửi.

Đặc tả chi tiết tại [Core API](api/core-api.md#611-operations-and-reporting) và
[Notification API](api/notification-api.md).
