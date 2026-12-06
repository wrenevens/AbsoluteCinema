# API tích hợp frontend khách hàng

Web gọi Core tại `VITE_CORE_API_URL`, mặc định là `http://localhost:3000/api/v1`. Core cấu hình origin của web qua `CORS_ORIGIN`. Web và Core cần cùng site để gửi cookie `SameSite=Strict`. API dùng envelope chuẩn, UUID cho ID, số nguyên VND cho tiền và ISO 8601 UTC cho timestamp. Frontend hiển thị giờ theo `Asia/Ho_Chi_Minh`. [Quy ước API](./conventions.md) · [OpenAPI Core](../../services/core/openai.yaml)

## API đã có

| Phạm vi | Endpoint |
| --- | --- |
| Danh mục | `GET /movies`, `GET /movies/:movieId`, `GET /movies/suggest`, `GET /genres` |
| Rạp, phòng, sơ đồ phòng | `GET /cinemas`, `GET /cinemas/:cinemaId`, `GET /cinemas/:cinemaId/auditoriums`, `GET /auditoriums/:auditoriumId`, `GET /auditoriums/:auditoriumId/seats/layout` |
| Giá ghế và combo | `GET /seat-prices`, `GET /combos` |
| Tài khoản | `GET /auth/me`, các route đăng ký, đăng nhập, refresh, đăng xuất, xác thực email, quên và đổi mật khẩu theo Core |
| Suất chiếu và ghế | `GET /showtimes`, `GET /showtimes/:showtimeId/seats`, `PUT /showtimes/:showtimeId/hold`, `DELETE /showtimes/:showtimeId/hold` |
| Đọc và hủy đơn của tài khoản | `POST /bookings/lookup`, `GET /bookings/:bookingId`, `GET /me/bookings`, `POST /bookings/:bookingId/cancel` |

## API lịch chiếu và ghế

- `GET /showtimes` trả các suất `on_sale` trong tương lai, theo giờ bắt đầu rồi theo ID. Bộ lọc và phân trang theo đặc tả Core.
- `GET /showtimes/:showtimeId/seats` trả sơ đồ và giá ghế theo định dạng từ Core. Backend dùng `available`, `held` và `sold`. Với `X-Booking-Session` hợp lệ, `heldUntil` cho biết ghế của chính phiên đó để giao diện đánh dấu đã chọn. Trình duyệt làm mới sơ đồ mỗi 5 giây.
- `PUT /showtimes/:showtimeId/hold` nhận `{ "seatIds": [...] }` gồm tối đa 8 ghế và header `X-Booking-Session`. Phiên dùng một chuỗi base64url từ 32 byte ngẫu nhiên. Thời gian giữ tối đa 5 phút và kết thúc trước hoặc đúng giờ bắt đầu. Các lần chỉnh lựa chọn giữ nguyên hết hạn của lượt giữ đang có. Xung đột trả `409 SEATS_UNAVAILABLE`.
- `DELETE /showtimes/:showtimeId/hold` nhả ghế của phiên và trả `204`. Core dùng chung khóa hàng suất chiếu khi giữ ghế, checkout và hủy đơn. Ràng buộc duy nhất trên lượt chiếm ghế đang hoạt động ngăn hai đơn chiếm cùng một ghế trên một suất.

## API tra cứu, lịch sử và hủy vé

- `POST /bookings/lookup` nhận `{ "bookingCode": "AB3DE7K9P2" }`. Mã gồm 10 ký tự Crockford Base32, có thể nhập chữ thường. JWT phải thuộc đúng tài khoản sở hữu đơn. UUID của người dùng trong đơn là căn cứ xác minh quyền truy cập. Mã sai định dạng trả `422`. Đơn không có hoặc thuộc tài khoản khác cùng trả `404`.
- Core tiếp tục hỗ trợ tra cứu bằng `{ code, contactEmail }` để trả tóm tắt và hủy đơn khách vãng lai qua `POST /bookings/lookup/cancel`.
- `GET /bookings/:bookingId` cấp dữ liệu cho `/booking/result?bookingId=<UUID>` và cho phép tải lại trang. `GET /me/bookings` trả lịch sử theo trang, mới nhất trước.
- `POST /bookings/:bookingId/cancel` áp dụng chính sách hiện hành của Core, kể cả điều kiện hủy vé đã thanh toán và số tiền hoàn. Core đánh dấu ghế đã giải phóng nhưng giữ bản ghi cho lịch sử. Đơn không đủ điều kiện hủy trả `409 BOOKING_NOT_CANCELLABLE`. Gửi lại yêu cầu hủy trả trạng thái hiện tại.
- Core trả `ticketStatus`, `paymentStatus`, `canCancel`, `cancelUntil`, `startsAt`, `endsAt`, `serverTime`, thông tin phim/rạp/phòng, ghế, combo, tiền và trạng thái hoàn tiền nếu đã có bản ghi. Đơn đã được Core xác nhận thanh toán có vé ở trạng thái `valid` đến sát `endsAt`, kể cả lúc phim đang chiếu. Đến `endsAt`, trạng thái vé chuyển sang `expired` và vẫn đọc được trong lịch sử. Frontend tạo QR văn bản từ mã và hai thời điểm. Nội dung ảnh QR đã lưu vẫn có thể đọc được sau khi vé hết hạn.

## Tích hợp giao diện còn lại

Core đã có `POST /bookings`, thanh toán giả lập qua `POST /bookings/:bookingId/payment`, danh mục combo thật và tra cứu/hủy cho khách vãng lai. Giao diện khách hàng hiện dùng tra cứu theo tài khoản và hiển thị kết quả từ Core. Luồng chọn combo thật, tạo đơn, khởi tạo thanh toán và tra cứu khách vãng lai còn cần nối vào giao diện. Email vé còn phụ thuộc Notification.

[Đặc tả Payment](./payment-api.md) · [Đặc tả Notification](./notification-api.md) · [Migration nghiệp vụ đặt vé](../../services/core/migrations/20261202120009_booking_foundation.js)
