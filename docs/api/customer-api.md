# API tích hợp frontend khách hàng

Web gọi Core tại `VITE_CORE_API_URL`, mặc định là `http://localhost:3000/api/v1`. Core cấu hình origin của web qua `CORS_ORIGIN`. Cookie làm mới đăng nhập (`SameSite=Strict`) yêu cầu Web và Core cùng site. API dùng envelope chuẩn, UUID cho ID, số nguyên VND cho tiền và ISO 8601 UTC cho timestamp. Frontend hiển thị giờ theo `Asia/Ho_Chi_Minh`. [Quy ước API](./conventions.md) · [OpenAPI Core](../../services/core/openai.yaml)

## API đã có

| Phạm vi | Endpoint |
| --- | --- |
| Danh mục | `GET /movies`, `GET /movies/:movieId`, `GET /movies/suggest`, `GET /genres` |
| Rạp, phòng, sơ đồ phòng | `GET /cinemas`, `GET /cinemas/:cinemaId`, `GET /cinemas/:cinemaId/auditoriums`, `GET /auditoriums/:auditoriumId`, `GET /auditoriums/:auditoriumId/seats/layout` |
| Giá ghế và combo | `GET /seat-prices`, `GET /combos` |
| Tài khoản | `GET /auth/me`, các route đăng ký, đăng nhập, refresh, đăng xuất, xác thực email, quên và đổi mật khẩu theo Core |
| Suất chiếu và ghế | `GET /showtimes`, `GET /showtimes/:showtimeId/seats`, `PUT /showtimes/:showtimeId/hold`, `DELETE /showtimes/:showtimeId/hold` |
| Tra cứu và hủy vé công khai | `POST /bookings/lookup`, `POST /bookings/lookup/cancel` |
| Đọc và hủy đơn theo tài khoản hoặc phiên đặt vé | `GET /bookings/:bookingId`, `GET /me/bookings`, `POST /bookings/:bookingId/cancel` |

## API lịch chiếu và ghế

- `GET /movies` áp dụng bộ lọc rạp, tỉnh/thành, định dạng, khoảng ngày và khung giờ lên cùng một suất đang mở bán trong tương lai trước khi đếm và phân trang phim. Giao diện giữ bộ lọc khi mở lịch của một phim.
- `GET /showtimes` trả các suất `on_sale` trong tương lai, theo giờ bắt đầu rồi theo ID. Bộ lọc và phân trang theo đặc tả Core.
- `GET /showtimes/:showtimeId/seats` trả sơ đồ và giá ghế theo định dạng từ Core. Backend dùng `available`, `held` và `sold`. Với `X-Booking-Session` hợp lệ, `heldUntil` cho biết hạn giữ ghế của phiên đó. Giao diện dùng `serverTime`, `heldUntil` và `nextChangeAt` để cập nhật khi ghế hết hạn.
- WebSocket tại `/api/v1/showtimes/:showtimeId/seats/live` gửi `{"type":"seats.ready"}` khi đăng ký nhận cập nhật thành công, rồi gửi `{"type":"seats.changed"}` sau khi DB xác nhận thay đổi. Web kết nối bằng `ws://` hoặc `wss://` theo URL Core và tải lại sơ đồ của phiên hiện tại khi nhận sự kiện. Nếu mất kết nối, trình duyệt tự kết nối lại và tạm cập nhật mỗi 5 giây.
- `PUT /showtimes/:showtimeId/hold` nhận `{ "seatIds": [...] }` gồm tối đa 8 ghế và header `X-Booking-Session`. Phiên dùng một chuỗi base64url từ 32 byte ngẫu nhiên. Thời gian giữ tối đa 5 phút và kết thúc trước hoặc đúng giờ bắt đầu. Các lần chỉnh lựa chọn giữ nguyên hết hạn của lượt giữ đang có. Xung đột trả `409 SEATS_UNAVAILABLE`.
- Web lưu mã phiên đặt vé trong cookie của trang để các tab dùng chung một nhóm ghế cho mỗi suất. Nếu phiên hoặc tài khoản đã có đơn chờ thanh toán cho suất đó, Core trả `409 BOOKING_ALREADY_PENDING` khi giữ thêm ghế hoặc tạo đơn mới.
- `DELETE /showtimes/:showtimeId/hold` nhả ghế của phiên và trả `204`. Core dùng chung khóa hàng suất chiếu khi giữ ghế, checkout và hủy đơn. Ràng buộc duy nhất trên lượt chiếm ghế đang hoạt động ngăn hai đơn chiếm cùng một ghế trên một suất.

## API tra cứu, lịch sử và hủy vé

- `POST /bookings/lookup` và `POST /bookings/lookup/cancel` công khai, nhận `{ code, contactEmail, contactPhone }`. Ba giá trị phải cùng khớp với thông tin được lưu trên một đơn. Mã gồm 10 ký tự Crockford Base32, nhận chữ thường. Email được đổi thành chữ thường. Số điện thoại có 9–15 chữ số, chấp nhận dấu `+` đầu số và dấu cách, chấm, gạch ngang giữa các số. Core so khớp chuỗi chữ số đã lưu.
- Thiếu trường hoặc sai định dạng trả `422`. Các trường hợp không xác minh được cùng trả `404` với thông báo “Không tìm thấy vé hoặc thông tin tra cứu không chính xác.” Hai route dùng chung giới hạn 10 yêu cầu mỗi phút trên mỗi IP. Kết quả công khai gồm dữ liệu vé và trạng thái, chỉ dùng mã đặt vé để nhận diện đơn.
- `POST /bookings` nhận thêm `contactPhone` để lưu cùng email của đơn. Client checkout cũ vẫn có thể đặt và thanh toán. Đơn thiếu số điện thoại chỉ truy cập được qua tài khoản sở hữu hoặc phiên đặt vé gốc.
- Khi tạo đơn, Core cấp tối đa 10 phút để thanh toán và giới hạn hạn cuối theo giờ bắt đầu chiếu. Trang thanh toán dùng `expiresAt` và `serverTime` từ Core để đếm ngược. Hết hạn thì Core từ chối khởi tạo thanh toán mới. Nếu AP Bank đang xử lý giao dịch, trang tiếp tục cập nhật kết quả đối soát.
- `GET /bookings/:bookingId` cấp dữ liệu cho `/booking/result?bookingId=<UUID>` và cho phép tải lại trang. `GET /me/bookings` trả lịch sử theo trang, mới nhất trước.
- Các trường mã vé `code` và `bookingCode` trả `null` cho đến khi Core xác nhận thanh toán. Tra cứu và hủy công khai đều trả cùng lỗi `404` nếu đơn chưa thanh toán, kể cả khi mã vé và thông tin liên hệ khớp.
- `POST /bookings/:bookingId/cancel` áp dụng chính sách hiện hành của Core, kể cả điều kiện hủy vé đã thanh toán và số tiền hoàn. Core đánh dấu ghế đã giải phóng nhưng giữ bản ghi cho lịch sử. Đơn không đủ điều kiện hủy trả `409 BOOKING_NOT_CANCELLABLE`. Gửi lại yêu cầu hủy trả trạng thái hiện tại.
- Core trả `ticketStatus`, `paymentStatus`, `canCancel`, `cancelUntil`, `startsAt`, `endsAt`, `serverTime`, thông tin phim/rạp/phòng, ghế, combo, tiền và trạng thái hoàn tiền nếu đã có bản ghi. Đơn đã được Core xác nhận thanh toán có vé ở trạng thái `valid` đến sát `endsAt`, kể cả lúc phim đang chiếu. Đến `endsAt`, trạng thái vé chuyển sang `expired` và vẫn đọc được trong lịch sử. QR ghi các giá trị mã vé, giờ bắt đầu và kết thúc theo giờ Việt Nam, chỗ ngồi, rạp và phòng chiếu. QR của tài khoản sở hữu hoặc phiên đặt vé gốc còn chứa thông tin xác thực soát vé khi Core cung cấp. Nội dung ảnh QR đã lưu vẫn có thể đọc được sau khi vé hết hạn.

## Checkout và vé điện tử

Giao diện chọn ghế tải combo từ `GET /combos`, tạo đơn bằng `POST /bookings` và
gọi `POST /bookings/:bookingId/payment` từ trang thanh toán. Khi Core xác nhận
đã thanh toán, khách xem vé QR trên web và nhận email qua Notification.

[Đặc tả Payment](./payment-api.md) · [Đặc tả Notification](./notification-api.md) · [Migration nghiệp vụ đặt vé](../../services/core/migrations/20261202120009_booking_foundation.js)
