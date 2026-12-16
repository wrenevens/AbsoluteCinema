# Kiểm thử và CI

GitHub Actions chạy bộ kiểm thử trên mỗi pull request và mỗi push vào `main`.
Job `quality` chạy lint, format, typecheck, Vitest, test AP Bank và Payment, và
`npm audit`. Job `integration` khởi động một stack Compose dùng riêng cho test,
chạy lại Vitest với PostgreSQL và coverage, rồi chạy Playwright Chromium.
Artifact `test-reports` chứa coverage HTML/LCOV và báo cáo Playwright. Khi một
kịch bản lỗi, Playwright lưu trace và ảnh màn hình để chẩn đoán.

## Chạy tại máy local

Dùng Node.js 22 mới nhất và tối thiểu 22.22.2. Từ thư mục gốc:

```bash
npm ci
npm test
npm run test:bank
npm run test:payments
```

Để chạy Playwright local, dùng `.env` của repo và khởi động PostgreSQL cùng
Mailpit:

```bash
npx playwright install chromium
docker compose up -d postgres mailpit
npm run test:e2e
```

Playwright local tạo hai database tạm trên PostgreSQL ở `127.0.0.1`, dùng
`POSTGRES_PORT` và `POSTGRES_ADMIN_PASSWORD` trong `.env`. Mỗi lần chạy dùng
backend riêng, dữ liệu demo mới và thanh toán giả lập. Playwright dừng backend
và xóa hai database tạm khi lần chạy kết thúc, kể cả khi test lỗi.

Giữ cổng Vite test `5174` và các cổng backend test `3300`–`3302` trống, hoặc đặt
`E2E_WEB_PORT` và `E2E_CORE_PORT` để đổi cổng Vite và cổng đầu tiên của backend.
Nếu PostgreSQL local dùng tài khoản quản trị khác `postgres`, đặt
`E2E_POSTGRES_USER`. Playwright dùng các cổng Mailpit trong `.env`.

Để chạy Vitest với PostgreSQL, khởi động một stack Compose riêng đã migrate và
seed rồi chạy `RUN_POSTGRES_TESTS=1 PAYMENT_MODE=simulated LOG_LEVEL=silent npm run test:coverage`.
Trên CI, Playwright dùng stack Compose của job và bỏ qua setup local. Bước cuối
của job chạy `docker compose down --volumes` kể cả khi test lỗi.

Coverage đo trên `services/core/src/**/*.ts`, vì Core là dịch vụ API trong repo
này. CI yêu cầu tối thiểu **60% line coverage**. Mở `coverage/index.html` hoặc
dùng `coverage/lcov.info` khi tổng hợp báo cáo. Mở báo cáo trình duyệt bằng
`npx playwright show-report`.

## Phạm vi theo mục 3.2

| Loại | Kiểm thử |
| --- | --- |
| Unit | Logic suất chiếu admin, bộ lọc và phân trang theo vai trò, schema đặt vé và giữ ghế, reducer, xác thực và giải mã QR. |
| Component | Form chính sách hủy vé, DataTable và SeatGrid. Kiểm tra giới hạn đầu vào, lỗi từ API, trạng thái ghế và thao tác bằng bàn phím. |
| Tích hợp API | Supertest và PostgreSQL. Bật `RUN_POSTGRES_TESTS=1` để chạy tám kịch bản, gồm cả seed doanh số và đối soát báo cáo. |
| E2E | Thiết lập rạp/phòng/sơ đồ ghế, danh mục, giá, combo và lịch chiếu. Đăng ký và xác thực qua Mailpit. Đặt vé có tài khoản và xem lịch sử. Đặt vé khách vãng lai và tra cứu. Vận hành suất chiếu với manager và staff, gồm kiểm tra phân quyền, soát vé lặp, chi tiết đơn và báo cáo. |
| Coverage | HTML và LCOV cho Core. Lần chạy với PostgreSQL đạt 78,93% dòng, 76,43% câu lệnh, 64,18% nhánh và 73,84% hàm. |

Các kịch bản trình duyệt dùng dịch vụ thanh toán giả lập của Compose. Các bộ test
Payment và AP Bank kiểm tra luồng tích hợp riêng. Test SQL dành cho môi trường
Supabase hosted cần môi trường tương ứng.

## Nghiệm thu Admin Portal

Chạy `npm run test:e2e -- e2e/admin.spec.ts e2e/dashboard.spec.ts e2e/admin-acceptance.spec.ts`
trên môi trường kiểm thử. Bộ ca xác minh thiết lập rạp, bảng giá, combo, lịch chiếu,
soát QR, danh sách khán giả, báo cáo và quyền theo vai trò. Ca tablet kiểm tra vòng
focus bằng Tab và Shift+Tab, đóng menu bằng Escape, chuyển sang desktop và điều
hướng báo cáo. Ca xóa combo kiểm tra dữ liệu còn sau khi hủy xác nhận. Ca staff
kiểm tra màn hình báo cáo bị chặn và Core trả HTTP 403.

Báo cáo Playwright đính kèm ảnh dashboard và menu ở 768 × 1024 px, dashboard
có số liệu từ đơn đã thanh toán, báo cáo ở 1280 × 900 px và màn hình staff bị
từ chối quyền. Các ảnh dùng dữ liệu kiểm thử.

## Tính đúng đắn của luồng nghiệp vụ

| Nơi kiểm tra | Kịch bản |
| --- | --- |
| PostgreSQL, đặt vé và hoàn tiền | Hai ca giữ ghế theo lô và thay lựa chọn bị xung đột. Lỗi khi ghi ghế của đơn phải rollback và cho phép thử lại cùng khóa. Dùng lại khóa với số lượng combo khác bị từ chối. Hủy lại đơn cũ sau khi ghế đã bán cho người khác giữ nguyên ghế của đơn mới và chỉ ghi một khoản hoàn cho đơn cũ. |
| Điều phối Payment | Từ chối ID thanh toán của đơn khác dù hai đơn có cùng số tiền. Cả hai đơn vẫn chờ thanh toán sau khi sự kiện bị từ chối. |
| PostgreSQL, lịch chiếu và báo cáo | Phân ngày của hai suất chiếu lúc 23:59 và 00:00 giờ Việt Nam. Đối soát doanh thu, vé và hoàn tiền qua hai rạp, với đơn có combo, vé đã soát và vé đã hủy. |
| PostgreSQL và hợp đồng báo cáo | Phân nhóm theo ngày, tuần và tháng. Đối soát hoàn tiền đã tất toán, ghế đôi, sức chứa đã lưu và tỷ lệ lấp đầy trên hai rạp. Kiểm tra số tổng qua nhiều trang, phạm vi manager và cấu trúc phản hồi theo schema OpenAPI. |
| Playwright, khách hàng | Đăng xuất rồi dùng lịch sử trình duyệt. Đăng nhập bằng tài khoản khác trong cùng trình duyệt và mở lại URL vé của tài khoản trước. |
| Playwright, quản trị | Hai phiên soát cùng mã vé, admin và manager xếp lịch trùng phòng cùng lúc, và manager lưu form sau khi bị chuyển sang rạp khác. |

## Kiểm thử bảo mật theo mục 3.1

| Hạng mục | Bằng chứng và giới hạn |
| --- | --- |
| JWT | `auth.tokens.test.ts` kiểm tra token sửa payload, hết hạn, `alg: none`, sai issuer/audience và sai khóa. |
| Refresh token | `auth.test.ts` kiểm tra cờ cookie, xoay vòng, token đã dùng lại, thu hồi khi đăng xuất và đổi mật khẩu. |
| Phân quyền và IDOR | Suite Core kiểm tra quyền theo role và rạp, mã đặt vé của khách khác và API chỉ trả dữ liệu trong phạm vi được phép. Playwright kiểm tra staff bị từ chối khi mở trang quản lý đặt vé. |
| Injection và XSS | Test PostgreSQL kiểm tra truy vấn gợi ý phim với ký tự SQL và từ chối trường sắp xếp ngoài danh sách. Test DataTable kiểm tra tên phim được render dưới dạng văn bản và test Notification kiểm tra HTML email được escape. |
| CSRF và CORS | Test refresh từ origin lạ trả 403. Test PostgreSQL kiểm tra preflight từ origin lạ không có header cho phép. |
| Giới hạn tải | Test đăng nhập vượt giới hạn trả 429, body quá lớn trả 413, và giữ ghế vượt giới hạn bị từ chối. |
| Server-to-server | Test Core kiểm tra webhook sai chữ ký, quá hạn và xử lý idempotent. Test Payment kiểm tra token dịch vụ sai audience, phạm vi hoặc TTL. |
| DTO và phản hồi lỗi | Test đặt vé admin/roster và tra cứu khách kiểm tra các trường riêng tư bị lược bỏ. Suite kiểm tra header `nosniff`. HTTPS và header của bản cloud cần xác minh trên bản triển khai. |
| Dependency và cấu hình | CI chạy `npm audit` với ngưỡng lỗi moderate trở lên. Kiểm tra lịch sử Git, log và bundle production là phần rà soát riêng của báo cáo nộp. |

Tài liệu yêu cầu tối thiểu tám trường hợp cho mỗi module và success/error cho
mỗi endpoint chính. Coverage toàn Core và các kịch bản trên không chứng nhận
toàn bộ module hoặc endpoint đạt hai ngưỡng đó.
