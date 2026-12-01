# Absolute Cinema — Cinema Ticket Booking

SOA-based cinema ticket booking system gồm React SPA và ba backend services:
**Core**, **Payment**, **Notification**, sử dụng PostgreSQL 17 và Knex.

Repository hỗ trợ chạy toàn bộ hệ thống bằng **Docker Compose**. Với cách chạy này,
không cần cài Node.js/npm trên máy để khởi động ứng dụng (chỉ cần Docker Desktop).

---

## 1. Chạy toàn bộ hệ thống bằng Docker (khuyến nghị)

### Yêu cầu

- Docker Desktop đã cài đặt và đang chạy.
- Docker Compose v2 (được tích hợp trong Docker Desktop).

### Bước 1: Tạo file môi trường

Tại thư mục gốc của project, copy `.env.example` thành `.env`.

PowerShell:

```powershell
Copy-Item .env.example .env
```

Git Bash:

```bash
cp .env.example .env
```

Có thể giữ các giá trị mặc định để chạy local. Đây chỉ là thông tin phát triển,
không sử dụng các mật khẩu mặc định khi triển khai production.

### Bước 2: Build và khởi động tất cả service

Chạy tại thư mục chứa `docker-compose.yml`:

```bash
docker compose up --build -d
```

Docker Compose sẽ tự động:

1. Khởi động PostgreSQL 17.
2. Đợi PostgreSQL vượt qua healthcheck.
3. Khởi tạo hai database riêng: `cinema_core_db` và `cinema_payment_db`.
4. Chạy migration cho Core và Payment.
5. Khởi động Core, Payment, Notification.
6. Build frontend React/Vite và phục vụ bằng Nginx.

**Chỉ cần lệnh trên để khởi động toàn bộ stack.** Hai service `core-migrate` và
`payment-migrate` là job chạy một lần; khi hoàn tất thành công, chúng có trạng thái
`Exited (0)`. Đây là trạng thái bình thường, không phải lỗi.

### Bước 3: Kiểm tra trạng thái

```bash
docker compose ps -a
```

Trạng thái mong đợi:

| Service | Trạng thái |
| --- | --- |
| `postgres` | `Up (healthy)` |
| `core-migrate` | `Exited (0)` |
| `payment-migrate` | `Exited (0)` |
| `core` | `Up` |
| `payment` | `Up` |
| `notification` | `Up` |
| `web` | `Up` |

### Bước 4: Mở ứng dụng

| Thành phần | URL |
| --- | --- |
| Frontend | http://localhost:5173 |
| Core API | http://localhost:3000 |
| Payment API | http://localhost:3001 |
| Notification API | http://localhost:3002 |
| PostgreSQL | `localhost:5432` |

Các endpoint `/health` và `/api-docs` chỉ khả dụng nếu service tương ứng đã khai báo
chúng trong source code.

### Các lệnh Docker thường dùng

```bash
# Xem log tất cả service
docker compose logs -f

# Xem log một service
docker compose logs -f core
docker compose logs -f payment
docker compose logs -f notification
docker compose logs -f postgres

# Dừng các container, giữ nguyên dữ liệu database
docker compose down

# Khởi động lại các container đã tạo
docker compose up -d

# Build lại image và khởi động
docker compose up --build -d

# Xem trạng thái
docker compose ps -a
```

> **Cảnh báo dữ liệu:** `docker compose down -v` sẽ xóa volume PostgreSQL (`pgdata`),
> đồng nghĩa xóa dữ liệu database local. Chỉ dùng khi muốn tạo database mới hoàn toàn
> hoặc khi cần chạy lại các script khởi tạo PostgreSQL từ đầu.

---

## 2. Cấu hình môi trường

Các biến được đọc từ file `.env` ở thư mục gốc. Những giá trị mặc định trong
`.env.example` dành cho local development.

| Nhóm | Biến chính | Ý nghĩa |
| --- | --- | --- |
| PostgreSQL | `POSTGRES_PORT`, `POSTGRES_ADMIN_PASSWORD` | Cổng và mật khẩu quản trị database |
| Core DB | `CORE_DB_NAME`, `CORE_DB_USER`, `CORE_DB_PASSWORD` | Database và tài khoản riêng của Core |
| Payment DB | `PAYMENT_DB_NAME`, `PAYMENT_DB_USER`, `PAYMENT_DB_PASSWORD` | Database và tài khoản riêng của Payment |
| API | `CORE_PORT`, `PAYMENT_PORT`, `NOTIFICATION_PORT` | Cổng backend publish ra máy host |
| Frontend | `CORS_ORIGIN` | Origin được backend cho phép |

Trong Docker network, backend kết nối PostgreSQL bằng hostname `postgres` và port
`5432`; không dùng `localhost` để kết nối giữa các container.

Nếu đổi tên database, role hoặc password sau khi volume đã được khởi tạo, các script
trong `infrastructure/postgres/` sẽ không tự chạy lại. Muốn khởi tạo lại theo cấu hình
mới, cần xóa volume bằng `docker compose down -v` (lưu ý sẽ mất dữ liệu).

---

## 3. Kiến trúc

```text
Browser
   |
   v
Web SPA / Nginx (:5173)
   |
   +---- Core API (:3000) ------------> PostgreSQL: cinema_core_db
   |
   +---- Payment API (:3001) ---------> PostgreSQL: cinema_payment_db
   |
   +---- Notification API (:3002)

PostgreSQL (:5432)
   +---- cinema_core_db
   +---- cinema_payment_db
```

- `web`: React 19 + Vite, build thành static assets và được Nginx phục vụ.
- `core`: Express + TypeScript, sử dụng database `cinema_core_db`.
- `payment`: Express + TypeScript, sử dụng database `cinema_payment_db`.
- `notification`: Express + TypeScript.
- `core-migrate` và `payment-migrate`: chạy Knex migrations trước khi backend tương ứng
  khởi động.
- `postgres`: PostgreSQL 17; dữ liệu được lưu trong Docker volume `pgdata`.

Hai database tách biệt và mỗi service backend dùng tài khoản database riêng. Không
tạo foreign key xuyên database; giao tiếp giữa service tuân theo API contracts.

---

## 4. Chạy chế độ phát triển không dùng Docker cho ứng dụng

Có thể chạy database bằng Docker nhưng chạy Node services và frontend trực tiếp trên
máy để debug.

Yêu cầu: Node.js **22 trở lên**, npm và Docker Desktop.

```bash
# 1. Cài dependencies tại thư mục gốc
npm ci

# 2. Khởi động PostgreSQL
docker compose up -d postgres

# 3. Chạy migrations
npm run db:migrate

# 4. (Tùy chọn) Nạp dữ liệu mẫu
npm run db:seed

# 5. Chạy ba backend services
npm run dev
```

Frontend chạy ở terminal khác:

```bash
cd apps/web
npm ci
Copy-Item .env.example .env   # PowerShell
npm run dev
```

Với Git Bash, dùng `cp .env.example .env` thay cho `Copy-Item`.

Frontend local mặc định dùng Core API tại `http://localhost:3000` (cấu hình bằng
`VITE_API_URL` trong `apps/web/.env`).

---

## 5. npm scripts

Chạy từ thư mục gốc:

| Command | Chức năng |
| --- | --- |
| `npm ci` | Cài dependencies theo lockfile cho các workspace |
| `npm run db:migrate` | Chạy migrations của Core, sau đó Payment |
| `npm run db:rollback` | Rollback batch migration gần nhất ở cả hai service |
| `npm run db:seed` | Nạp dữ liệu mẫu cho Core |
| `npm run dev` | Chạy Core, Payment và Notification ở chế độ watch |
| `npm run lint` | Kiểm tra ESLint |
| `npm run format` | Format source bằng Prettier |
| `npm run typecheck` | TypeScript strict typecheck |
| `npm run check` | Chạy các bước kiểm tra chất lượng |
| `npm test` | Chạy Vitest |

---

## 6. Repository layout

```text
docker-compose.yml               Docker Compose cho toàn bộ stack
Dockerfile.service               Dockerfile dùng chung cho backend services
.env.example                     Mẫu biến môi trường
infrastructure/postgres/
  init.sh                        Khởi tạo role/database và gọi init.sql
  init.sql                       SQL khởi tạo database, quyền và extensions
apps/web/
  Dockerfile                     Multi-stage build frontend + Nginx
  nginx.conf                     Nginx config cho SPA
docs/
  constraint.md                  Project requirements and constraints
  database/                      DBML và SQL database reference
  api/                            API conventions và service contracts
services/
  core/                           Core service, migrations, seeds, tests
  payment/                        Payment service, migrations, seeds, tests
  notification/                   Notification service và tests
```

---

## 7. Database rules

1. **DBML là tài liệu thiết kế; Knex migrations đã commit là nguồn thực thi schema.**
   Không tự ý tạo hoặc sửa bảng thủ công.
2. Không sửa migration đã được áp dụng trên máy khác. Tạo migration mới có timestamp
   và triển khai `down()` tương ứng.
3. Migration phải chạy được trên database trống.
4. Không tạo foreign key xuyên database.
5. PostgreSQL init scripts chỉ chạy khi Docker volume được tạo mới.

### Demo data

Có thể nạp dữ liệu mẫu bằng:

```bash
npm run db:seed
```

Lệnh này chạy từ máy host sau khi đã cài dependencies và cấu hình kết nối database
trong `.env`. Không tự động chạy trong quy trình Docker Compose mặc định.

---

## 8. Troubleshooting

| Hiện tượng | Cách xử lý |
| --- | --- |
| Docker không kết nối được daemon | Mở Docker Desktop, đợi Docker Engine chạy rồi thử lại |
| `postgres` chưa healthy | Chạy `docker compose logs postgres --tail=100` để xem lỗi khởi tạo |
| `core-migrate` hoặc `payment-migrate` lỗi | Xem `docker compose logs core-migrate` hoặc `docker compose logs payment-migrate` |
| Backend không khởi động | Xem log bằng `docker compose logs core`, `docker compose logs payment` hoặc `docker compose logs notification` |
| Port đã được sử dụng | Đổi port tương ứng trong `.env`, sau đó chạy lại `docker compose up -d` |
| Thay đổi init SQL nhưng không có tác dụng | Init script chỉ chạy trên volume mới; cần `docker compose down -v` rồi chạy lại (sẽ xóa dữ liệu) |
| `Missing ... DB ...` khi chạy Node trực tiếp | Kiểm tra `.env` ở thư mục gốc và các biến kết nối database |
| `npm run format:check` thất bại | Chạy `npm run format`, sau đó kiểm tra lại |

Khi cần báo lỗi, gửi kết quả các lệnh sau:

```bash
docker compose ps -a
docker compose logs --tail=100
```

---

## 9. Status

Trạng thái implementation của từng module/API được theo dõi trong source code và các
tài liệu hợp đồng tại `docs/api/`. README này mô tả cách khởi chạy môi trường local;
không đồng nghĩa mọi nghiệp vụ trong hệ thống đã hoàn thiện.
