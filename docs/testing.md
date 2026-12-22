# Kiểm thử và CI

GitHub Actions chạy bộ kiểm thử trên mỗi pull request và mỗi push vào `main`.
Job `quality` chạy lint, format, typecheck, Vitest, test AP Bank và Payment, và
`npm audit`. Job `integration` khởi động một stack Compose dùng riêng cho test,
chạy lại Vitest với PostgreSQL và coverage, rồi chạy Playwright Chromium trên SPA
được phục vụ từ container `web`.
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
Trên CI, `E2E_COMPOSE_WEB=1` để Playwright dùng SPA và API qua cổng web của Compose,
bỏ qua Vite và setup database tạm. Để kiểm thử theo cách này trên máy local, khởi
động một stack demo trên database riêng rồi chạy `E2E_COMPOSE_WEB=1 npm run test:e2e`.
Nếu đã thay `WEB_PORT`, đặt `E2E_WEB_PORT` bằng cùng giá trị. Bước cuối của job CI
chạy `docker compose down --volumes` để dọn dữ liệu của job.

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
| Coverage | HTML và LCOV cho Core. Lần chạy Goal 5 với PostgreSQL đạt 81,64% dòng, 79,21% câu lệnh, 67,07% nhánh và 78,47% hàm. |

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

## Responsive và khả năng tiếp cận

Goal 6 dùng Chromium và axe-core với các quy tắc WCAG mức A/AA. Lượt quét gồm
22 trạng thái khách hàng ở 360, 768 và 1280 px, cùng 27 trạng thái Admin ở 768
và 1280 px. Dữ liệu kiểm thử có suất mở bán và đơn đã thanh toán có combo. Trang
chủ, lịch chiếu, chọn ghế, checkout, vé, tra cứu và tài khoản nằm trong phạm vi
khách hàng. Phạm vi Admin gồm dashboard, danh mục, sơ đồ ghế, lịch, chi tiết đơn,
soát vé, báo cáo và cài đặt. 120 lượt quét không phát hiện lỗi tự động hoặc tràn
ngang ở cấp tài liệu.

Ở các form đã sửa, tỉ lệ tương phản của viền ô nhập `#64748b` là 4,76:1
trên nền trắng và 4,55:1 trên nền `#f8fafc`. Ngưỡng đối với tín hiệu thị giác
cần thiết để nhận biết trường nhập là 3:1.
[WCAG 2.2, tiêu chí 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html).

`e2e/customer.spec.ts` kiểm tra gợi ý tìm phim bằng phím mũi tên, Escape, Enter và
focus cùng mô tả lỗi ở form tra cứu vé. `e2e/admin-acceptance.spec.ts` kiểm tra
Tab vào đúng một ngày trong lịch, phím mũi tên qua giao năm, Enter chọn ngày,
cuộn bảng và chỉnh ô cuối của sơ đồ 100 cột trên tablet.

Ảnh nền, nội dung bị cắt trong vùng cuộn và focus guard của Radix có trường hợp
axe để lại ở trạng thái cần kiểm tra thủ công. Phạm vi xác minh lần này dùng
Chromium và thao tác bàn phím. Kiểm thử bằng trình đọc màn hình và trên các
trình duyệt khác chưa được thực hiện.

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
| Dependency và cấu hình | `npm audit --audit-level=moderate` trả 0 cảnh báo. Git chỉ theo dõi các file `.env.example` trong nhóm tên cấu hình đã kiểm tra, và lịch sử các nhánh local không có commit cho `.env` hoặc `.env.local`. Bản build production có biến Vite công khai dùng để đối chứng và không chứa tám giá trị giả cho cấu hình riêng tư trong 59 chunk JS. Bốn request thử ở Core, Payment và Notification có log theo request ID và không ghi lại các giá trị giả dùng cho mật khẩu, header, cookie hoặc body. |

Các kết quả trên dùng cấu hình cục bộ và dữ liệu giả. HTTPS, cookie và
header bảo mật trên bản triển khai công khai cần được kiểm tra tại môi trường đó.

## Bằng chứng Goal 5

Chạy `RUN_POSTGRES_TESTS=1 PAYMENT_MODE=simulated LOG_LEVEL=silent npm run test:coverage`
trên một container PostgreSQL 17 tạm, qua cổng loopback riêng. Hai database Core và
Payment được migrate, Core được seed, và cả tám nhóm tích hợp PostgreSQL đều đạt.
Vitest đạt **570/570 ca trong 50 file**. Ngưỡng CI cho Core là **60% coverage dòng**.
Kết quả chi tiết nằm trong `coverage/index.html` và `coverage/lcov.info`.

Playwright Chromium đạt 12/12 ca Admin và 7/7 ca khách hàng trong hai lượt chạy
cục bộ, mỗi lượt dùng database riêng trên PostgreSQL của Compose.
`npm run test:bank` đạt 2/2 file và `npm run test:payments` đạt 1/1 file.

### Số ca theo module Core

Bảng đếm các ca đặt tên trong Vitest theo module chính, gồm unit, router,
hợp đồng và tích hợp PGlite. Tám nhóm PostgreSQL chạy riêng và nằm ngoài bảng.

| Module | Ca đạt | Bộ kiểm thử trong `services/core/tests` |
| --- | ---: | --- |
| Auditoriums | 25 | `auditoriums.test.ts` |
| Auth | 54 | `auth.test.ts`, `auth.tokens.test.ts` |
| Bookings | 25 | `booking-schemas.test.ts`, `payment-coordination.test.ts` |
| Chat | 8 | `chat.test.ts` |
| Cinemas | 21 | `cinemas.test.ts` |
| Combos | 8 | `combos.test.ts` |
| Genres | 17 | `genres.test.ts` |
| Movies | 85 | `movies.test.ts`, `movies.write.test.ts`, `movies.openapi.test.ts`, `movie-schedule-filters.test.ts` |
| Notifications | 10 | `notification-outbox.test.mjs` |
| Reports | 11 | Nhóm analytics trong `operations.test.ts` |
| Seat prices | 14 | `seat-prices.test.ts` |
| Seats | 29 | `seats.test.ts` |
| Showtimes | 8 | `showtimes.test.ts` |
| Tickets | 8 | Nhóm check-in và roster trong `operations.test.ts` |
| Users | 16 | `users.test.ts` |

### Thành công và lỗi ở các API nghiệp vụ chính

| Luồng | Kết quả thành công và phản hồi lỗi đại diện | Bộ kiểm thử |
| --- | --- | --- |
| Đăng ký và phiên đăng nhập | Đăng ký, đăng nhập, làm mới, đăng xuất, xác thực email và đổi hoặc khôi phục mật khẩu. Sai dữ liệu, thiếu xác thực hoặc sai origin trả 401, 403 hoặc 422. | `auth.test.ts`, `auth.tokens.test.ts` |
| Thiết lập rạp, phim và giá | Danh sách, chi tiết và thao tác ghi cho rạp, phòng, sơ đồ ghế, thể loại, phim, combo và bảng giá. ID hoặc lựa chọn sai, thiếu quyền và xung đột dữ liệu có ca lỗi riêng. Giá ghế công khai không yêu cầu đầu vào, nên ca lỗi mô phỏng lỗi kho dữ liệu và xác minh phản hồi 500 đã được chuẩn hóa. | Các bộ catalog trong bảng trên |
| Vận hành suất chiếu | Xem danh sách, chi tiết và ghế, tạo nháp, sửa lịch, đổi trạng thái. Có ca từ chối lịch trùng, thao tác ngoài rạp được phân công, tham số sai và hủy suất còn giao dịch hoạt động. | `showtimes.test.ts`, `payment-coordination.test.ts` |
| Đặt và thanh toán vé | Giữ, nhả ghế, tạo đơn, khởi tạo thanh toán, tra cứu, đọc lịch sử và hủy. Có ca thiếu phiên đặt hoặc khóa tạo đơn, xung đột ghế, tài khoản ngoài đơn và trạng thái không cho phép hủy. | `customer-bookings.postgres.integration.ts`, `payment-coordination.test.ts` |
| Quản lý đặt vé, người dùng và chính sách | Xem danh sách, chi tiết, hủy đơn, lưu chính sách, đổi vai trò, khóa và mở khóa. Có ca manager ngoài phạm vi, thiếu quyền, không tìm thấy hồ sơ hoặc chính sách không hợp lệ. | `local-operations.postgres.integration.ts`, `booking-policy.postgres.integration.ts`, `users.test.ts` |
| Check-in, danh sách khán giả và báo cáo | Quét vé đã thanh toán, đọc lại kết quả soát, xem roster và đối soát báo cáo. Có ca thiếu quyền, khác rạp, vé chưa thanh toán, khoảng ngày và phân trang sai. | `operations.test.ts`, `analytics.postgres.integration.ts` |
| Dịch vụ phụ trợ | Chat khôi phục hội thoại và trả lời với dữ liệu công khai, từ chối phiên hoặc dữ liệu sai. Payment và Notification kiểm tra phản hồi thành công và từ chối yêu cầu thiếu quyền hoặc dữ liệu không hợp lệ bằng dịch vụ thử. | `chat.test.ts`, `services/payment/tests`, `services/notification/tests` |
