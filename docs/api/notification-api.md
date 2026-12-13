# Notification Service API

Notification nhận dữ liệu vé từ Core, tạo ảnh QR và gửi qua SMTP. Dịch vụ không sở hữu bảng dữ liệu.

## Gửi vé điện tử

`POST /api/v1/notifications/email` nhận header `X-Service-Key` và body JSON chứa
`bookingId`, `to`, `bookingCode`, `movieTitle`, `cinemaName`, `auditoriumName`,
`startsAt`, `seats` (danh sách `{ rowNo, colNo }`) và `qrToken` của Core. Core gửi
thêm `showtimeId` và `endsAt` qua hai trường tùy chọn.
Xem [OpenAPI Notification](../../services/notification/openai.yaml).

SMTP chấp nhận thư trả `200` với `data.status = "sent"`. Sai khóa trả `401`, dữ liệu
không hợp lệ trả `422`, sự cố tạo hoặc gửi thư trả `503`. QR ghi các giá trị mã vé,
giờ bắt đầu và kết thúc theo giờ Việt Nam, chỗ ngồi, rạp và phòng chiếu. Khi có `showtimeId`,
QR đính kèm chứa mã `AC1` để trang soát vé tự nhận diện suất chiếu. Với QR từ dữ liệu cũ
chỉ chứa `qrToken`, nhân viên chọn suất chiếu trên giao diện soát vé.

Core tìm các đơn còn hiệu lực đã thanh toán hoặc soát vé mà chưa có `ticket_sent_at`.
Worker khóa theo đơn, chạy mỗi 10 giây và thử lại sau 1 phút khi gặp lỗi. Core cập nhật
`ticket_sent_at` khi Notification xác nhận. SMTP và PostgreSQL xác nhận riêng, nên một
lần ngắt kết nối đúng lúc có thể dẫn tới thư trùng. Mỗi đơn dùng cùng một `Message-ID`.

## Chạy local

Compose khởi động Mailpit cùng backend. Mở hộp thư tại `http://localhost:8025`. Nếu chạy
dịch vụ Node trực tiếp, trỏ `SMTP_HOST` và `SMTP_PORT` của Notification đến máy chủ SMTP
local. Hai dịch vụ phải dùng cùng `NOTIFICATION_API_KEY`. Local có thể dùng
`SERVICE_API_KEY` làm giá trị dự phòng.

Kiểm thử bằng `npm test`, bao gồm xác thực, kiểm chứng body, tạo QR PNG, escape HTML
và xử lý lỗi SMTP.
