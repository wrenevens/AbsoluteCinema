# Hợp đồng tích hợp frontend khách hàng

Frontend khách hàng đã kết nối danh mục phim, xác thực và dữ liệu rạp/phòng với Core. Phần còn thiếu để đặt vé thật là lịch chiếu, trạng thái và giữ ghế, đơn đặt vé, thanh toán, vé điện tử, tra cứu và hủy. Các endpoint ở mục đề xuất là **dự thảo để FE và BE thống nhất**. Adapter HTTP hiện gọi các route đã có trong mã nguồn.

## Kết nối hiện tại

Web lấy `VITE_CORE_API_URL` từ `apps/web/.env.local`, mặc định là `http://localhost:3000/api/v1`. Core cấu hình origin của web trong `CORS_ORIGIN` và URL trang mở từ email trong `APP_BASE_URL`. Login, refresh và logout gửi `credentials: 'include'`. Các request cần xác thực gửi `Authorization: Bearer <accessToken>`. Triển khai phải giữ web và Core cùng site hoặc dùng reverse proxy phù hợp để refresh cookie `SameSite=Strict` hoạt động. [Quy ước API](./conventions.md) · [Cấu hình chạy local](../../README.md#1-quick-start)

| Adapter | Endpoint Core hiện được web gọi | Cách sử dụng |
| --- | --- | --- |
| `customerCatalogApi` | `GET /movies`, `GET /movies/:movieId`, `GET /movies/suggest?q=`, `GET /genres` | Danh mục dùng `page`, `limit`, `search`, `genreId`, `ageRating` và `meta.pagination`. Gợi ý dùng `id`, `title`. Thẻ phim dùng `posterUrl`, `durationMinutes`, `ageRating`, `genreIds`. |
| `customerVenuesApi` | `GET /cinemas`, `GET /cinemas/:cinemaId`, `GET /cinemas/:cinemaId/auditoriums`, `GET /auditoriums/:auditoriumId`, `GET /auditoriums/:auditoriumId/seats/layout` | Danh sách rạp/phòng dùng trong preview. Layout dùng `auditoriumId`, `width`, `height`, và các ghế `{ id, rowNo, colNo, type }`. Ghế đôi chiếm hai cột. |
| `customerAuthApi` | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/verify-email`, `/auth/resend-verification`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/change-password` và `GET /auth/me` | Login/refresh trả `accessToken`, `tokenType`, `expiresIn`. Hồ sơ hiện dùng `email`, `fullName`, `phoneNumber`. Form đăng ký yêu cầu họ tên và số điện thoại. Logout trả `204`. |
| `customer/api/pricing` | `GET /seat-prices` | Trả `{ format, seatType, price }`. Màn hình chọn ghế dùng giá cơ bản theo định dạng và loại ghế để hiển thị tạm tính trong luồng xem trước. |

Các module trong [`customer/api`](../../apps/web/src/customer/api) dùng chung `apiClient`. Feature giữ query key, cache, retry và xử lý trạng thái giao diện. Không có cấu hình Payment hoặc Notification trong web. Các yêu cầu liên dịch vụ nằm ở phía server theo kiến trúc dự án. [Mã mount route Core](../../services/core/src/app.ts)

`GET /seat-prices` cần cột `format` trong `core.seat_prices` từ migration `20261202120007_align_layout_and_pricing.js`. `GET /combos` có đặc tả và đang chờ Core mount router. [Migration giá ghế](../../services/core/migrations/20261202120007_align_layout_and_pricing.js) · [Đặc tả Core](./core-api.md)

## Hợp đồng cần chốt với backend

Các path bên dưới tính từ `/api/v1` của Core. Dùng envelope chuẩn của repo, UUID cho tài nguyên, ISO 8601 UTC cho timestamp và số nguyên VND cho tiền. FE định dạng ngày giờ theo `Asia/Ho_Chi_Minh`. API trả lỗi với `error.code` ổn định và `meta.requestId` để đối chiếu log. [Quy ước API](./conventions.md)

| Phạm vi | Route hoặc hành động đề xuất | FE cần từ BE |
| --- | --- | --- |
| Lịch chiếu | `GET /showtimes`, `GET /showtimes/:showtimeId` | List có phân trang và lọc theo `movieId`, `cinemaId`, khoảng ngày, định dạng và khoảng giờ. Mỗi suất cần `id`, `movieId`, `startsAt`, `endsAt`, `format`, `status`, thông tin rạp/phòng hoặc ID tương ứng, và số ghế còn nếu hiển thị trên thẻ. Detail phải đủ để mở thẳng `/booking/:showtimeId`. Chốt suất nào công khai và trạng thái nào cho phép đặt. |
| Sơ đồ và tình trạng ghế | `GET /showtimes/:showtimeId/seats` | Kích thước sơ đồ hoặc tham chiếu layout, `seatId`, tọa độ, loại `regular`/`vip`/`couple`, tình trạng ghế và dấu hiệu ghế đang do phiên hiện tại giữ. Chốt tên các trạng thái. Có giá theo suất nếu bảng giá chung chưa đủ để hiển thị dự tính. |
| Giữ và nhả ghế | `PUT /showtimes/:showtimeId/hold`, `DELETE /showtimes/:showtimeId/hold` | Nhận bộ `seatIds` và trả ghế đã giữ cùng `expiresAt` cho cả phiên guest. BE kiểm tra ghế còn trống và luồng hết hạn, trả `409` khi có xung đột. FE dùng thời hạn từ server cho đồng hồ đếm ngược và cập nhật lại sơ đồ khi hết hạn hoặc có xung đột. |
| Combo và giá | `GET /combos` theo đặc tả, `GET /seat-prices` hiện có | Combo đang bán gồm `id`, `name`, `description`, `imageUrl`, `price`. Core tính giá thực tế của từng ghế và combo tại checkout, trả chi tiết giá và tổng bằng VND. |
| Tạo đơn | `POST /bookings` | Body đề xuất gồm `showtimeId`, `seatIds`, danh sách `{ comboId, quantity }`, `contactName`, `contactEmail`. Phiên giữ ghế được xác minh ở Core. Response cần `bookingId`, `status`, thời hạn thanh toán, giá từng dòng và tổng tiền. Hỗ trợ cả guest lẫn customer và dùng `Idempotency-Key` cho lần gửi lại cùng yêu cầu. |
| Thanh toán và đọc kết quả | `POST /bookings/:bookingId/payment`, `GET /bookings/:bookingId` | Core tạo thanh toán qua Payment. FE cần `paymentId`, trạng thái, thời hạn và URL/hành động tiếp theo nếu luồng giả lập cần. API đọc đơn sau khi quay lại hoặc reload phải xác nhận trạng thái thật, phân biệt chờ, thất bại, hết hạn và đã trả tiền. Chốt cách guest chứng minh quyền đọc đơn sau redirect. |
| Tra cứu, vé, lịch sử, hủy | `POST /bookings/lookup`, `GET /me/bookings`, `POST /bookings/:bookingId/cancel` | Tra cứu cần mã đặt chỗ và cơ chế xác minh guest đã chốt. Trả vé đã thanh toán với mã, phim, rạp/phòng, giờ chiếu, ghế, số tiền và QR theo quyền. Lịch sử khách hàng phân trang. Dữ liệu đơn cần cho FE biết có được hủy hay không và hiển thị tiến độ hoàn tiền nếu có. |
| Chỉnh hồ sơ | `PATCH /auth/me` | Chốt trường được chỉnh, payload/validation và response hồ sơ. `GET /auth/me` có thể cấp dữ liệu điền sẵn cho khách đã đăng nhập. |

BE cần làm rõ quy tắc trước khi đóng hợp đồng. Các migration đã có nền tảng `showtimes`, `seat_holds`, `bookings`, `booking_seats`, `booking_combos`, hoàn tiền và tiếp nhận sự kiện thanh toán. Route nghiệp vụ vẫn cần xử lý giữ ghế cạnh tranh, chuyển giữ ghế thành đơn trong transaction, đồng bộ kết quả thanh toán và gửi vé. [Migration Core](../../services/core/migrations/20261202120009_booking_foundation.js)

- **Core và FE** thống nhất quy tắc công khai lịch, ngày/khung giờ theo múi giờ rạp, cách đếm ghế đôi và từ điển trạng thái/`error.code`. Chốt cookie giữ ghế guest, thời hạn và gia hạn, thao tác hết hạn, giá áp dụng và quyền đọc/tra cứu/hủy. FE nhận thời hạn từ server.
- **Core và Payment** thống nhất dữ liệu khởi tạo, cách giả lập thành công/thất bại, xử lý callback lặp và kết quả đến sau khi đơn hết hạn, chính sách hủy/hoàn tiền và thời hạn idempotency. Dự thảo này đi theo hướng web gọi Core và Core gọi Payment. [Đặc tả Payment](./payment-api.md)
- **Core và Notification** thống nhất dữ liệu vé/QR, gửi email khi đã xác nhận thanh toán và cách thử lại khi gửi lỗi. Trình duyệt dùng dữ liệu vé qua API Core theo quyền truy cập. [Đặc tả Notification](./notification-api.md)

## Phần còn lại của frontend khách hàng

| Thứ tự | Hiện trạng | Việc FE cần hoàn tất |
| --- | --- | --- |
| 1. Lịch chiếu thật | Lịch mẫu 2D được sinh từ rạp/phòng thật và dùng ID `preview\|…`. Trang chủ và màn hình chọn suất có bộ lọc lịch mẫu. | Đổi query sang lịch thật, tải theo ngày với trạng thái tải/lỗi/rỗng/hết vé và giữ bộ lọc trong URL. Mở sơ đồ bằng UUID thật và khôi phục được khi reload. |
| 2. Ghế và combo | Có thể chọn thử ghế trên sơ đồ phòng, chọn combo mẫu và xem tạm tính từ giá ghế cơ bản của Core. | Hiển thị trạng thái ghế khả dụng/đang giữ/đã bán, đồng bộ trạng thái, đếm ngược, xử lý tranh ghế và thay combo mẫu bằng API. WebSocket thuộc phần mở rộng. |
| 3. Checkout | Có tóm tắt xem trước và form liên hệ yêu cầu email, số điện thoại. Hồ sơ có thể điền sẵn cho khách đã đăng nhập. | Xác nhận ghế/combo/giá từ Core, gọi tạo đơn và khởi tạo thanh toán. Xử lý giữ ghế hết hạn, giá thay đổi, lỗi và gửi lại có idempotency. |
| 4. Kết quả và vé | `/booking/result` hiển thị trạng thái chưa khả dụng. `?preview=1` mở vé mẫu. | Lấy trạng thái thật từ Core, xử lý đang chờ/thất bại/hết hạn và phục hồi khi reload. Hiển thị mã vé, QR theo quyền, xác nhận luồng email trong Mailpit. |
| 5. Tra cứu, hủy và lịch sử | `/lookup` và menu khách có form email, số điện thoại và thông báo chưa khả dụng. Mục lịch sử đang chờ API. | Chốt xác minh guest với Core, nối form tra cứu, chi tiết vé, lịch sử phân trang, xác nhận hủy và cập nhật hoàn tiền. |
| 6. Tài khoản | Đăng ký, xác thực, đăng nhập, đăng xuất, đọc hồ sơ, quên/đặt lại/đổi mật khẩu đã dùng Auth API. Hồ sơ chỉ đọc. | Chỉnh hồ sơ chờ `PATCH /auth/me`. Khi thêm API bảo vệ, làm sạch cache dữ liệu riêng khi đăng xuất. |
| 7. Kiểm thử và hiệu năng | Có unit test cho một số hàm preview, kết quả và đăng ký. Bundle JS chính hiện khoảng 486 KB gzip trong `npm run build --workspace apps/web`. | Bổ sung kiểm thử component và E2E trên Compose. Kiểm tra 360/768/1280 px, bàn phím, lỗi mạng, hai phiên tranh một ghế và redirect/reload. Tách luồng admin và đặt vé theo route, đo lại mục tiêu ≤ 250 KB gzip và Lighthouse desktop ≥ 80. |

Mốc tích hợp đầu tiên nên đi qua được **một phim có poster và suất mở bán → chọn và giữ ghế → checkout guest → thanh toán giả lập → nhận QR/email → tra cứu được sau reload**. Sau đó chạy lại với customer đã đăng nhập, kiểm tra lịch sử và hủy theo chính sách. Phạm vi chức năng và chất lượng theo [yêu cầu dự án](../constraint.md).
