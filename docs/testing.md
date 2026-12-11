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

Để chạy kiểm thử PostgreSQL và trình duyệt, dùng stack Compose với dữ liệu demo
riêng. Các test trình duyệt tạo dữ liệu thật trong stack này. Chép
`.env.example` sang `.env` trong checkout kiểm thử mới, rồi chạy:

```bash
npx playwright install chromium
PAYMENT_MODE=simulated MAIL_DRIVER=smtp docker compose up -d --build --wait
RUN_POSTGRES_TESTS=1 PAYMENT_MODE=simulated LOG_LEVEL=silent npm run test:coverage
npm run test:e2e
```

Giữ cổng Vite `5173` trống. Nếu dùng cổng backend khác, đặt
`VITE_CORE_API_URL` và `E2E_MAILPIT_URL` cho Playwright. Cấu hình PostgreSQL phía
host phải trỏ đến các database Core và Payment của stack kiểm thử. Đặt
`SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` và `SEED_DEMO_PASSWORD` nếu stack
dùng thông tin đăng nhập demo khác các giá trị trong `.env.example`.

Coverage đo trên `services/core/src/**/*.ts`, vì Core là dịch vụ API trong repo
này. CI yêu cầu tối thiểu **60% line coverage**. Mở `coverage/index.html` hoặc
dùng `coverage/lcov.info` khi tổng hợp báo cáo. Mở báo cáo trình duyệt bằng
`npx playwright show-report`.

## Phạm vi theo mục 3.2

| Loại | Kiểm thử |
| --- | --- |
| Unit | Logic suất chiếu admin, bộ lọc và phân trang theo vai trò, schema đặt vé và giữ ghế, reducer, xác thực và giải mã QR. |
| Component | Form chính sách hủy vé, DataTable và SeatGrid. Kiểm tra giới hạn đầu vào, lỗi từ API, trạng thái ghế và thao tác bằng bàn phím. |
| Tích hợp API | Supertest và PostgreSQL. Sáu kịch bản PostgreSQL hiện có được đưa vào Vitest khi bật `RUN_POSTGRES_TESTS=1`, gồm đăng ký, chính sách đặt vé, dữ liệu khách hàng, vận hành/báo cáo, danh mục phim và bán vé. |
| E2E | Thiết lập rạp/phòng/sơ đồ ghế, danh mục, giá, combo và lịch chiếu. Đăng ký và xác thực qua Mailpit. Đặt vé có tài khoản và xem lịch sử. Đặt vé khách vãng lai và tra cứu. Vận hành suất chiếu với manager và staff, gồm kiểm tra phân quyền, soát vé lặp, chi tiết đơn và báo cáo. |
| Coverage | HTML và LCOV cho Core. Lần chạy với PostgreSQL đạt 78,93% dòng, 76,43% câu lệnh, 64,18% nhánh và 73,84% hàm. |

Các kịch bản trình duyệt dùng dịch vụ thanh toán giả lập của Compose. Các bộ test
Payment và AP Bank kiểm tra luồng tích hợp riêng. Test SQL dành cho môi trường
Supabase hosted cần môi trường tương ứng.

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
