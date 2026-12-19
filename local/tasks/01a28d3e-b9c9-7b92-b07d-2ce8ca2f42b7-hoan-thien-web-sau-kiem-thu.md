# Hoàn thiện web sau kiểm thử

Phạm vi dựa trên năm tiêu chí đầu của mục 4.2 trong `.local/requirements.md` và các khoảng trống đã ghi nhận khi nghiệm thu Admin và luồng khách hàng.

- [x] **Goal 1. Thêm thao tác hủy đặt chỗ từ Admin.** Dùng API Core hiện có, xác nhận trước khi hủy, hiển thị điều kiện và phản hồi phù hợp, cập nhật chi tiết đơn và danh sách. Kiểm tra quyền, trạng thái đơn, phản hồi lỗi và dữ liệu sau khi tải lại.
- [x] **Goal 2. Rà soát chức năng Admin và luồng khách hàng còn thiếu.** Đối chiếu các trang đang chờ API và luồng hủy suất chiếu với phạm vi bắt buộc, rồi hoàn thiện các khoảng trống thuộc phạm vi đó.
- [x] **Goal 3. Hoàn thiện tài liệu API và module.** Bổ sung README còn thiếu và kiểm tra đặc tả OpenAPI của ba dịch vụ.
- [x] **Goal 4. Rà soát định tuyến và phân tách bundle.** Đối chiếu phiên bản React Router với yêu cầu, kiểm tra cách nâng cấp phù hợp và tải theo route cho các trang chính.
- [x] **Goal 5. Bổ sung bằng chứng bảo mật và kiểm thử.** Chạy bộ PostgreSQL trên dữ liệu riêng, đo coverage và bổ sung ca tối thiểu theo module và endpoint chính còn thiếu.
- [x] **Goal 6. Hoàn thiện responsive và khả năng tiếp cận.** Kiểm tra các trang khách hàng ở 360, 768 và 1280 px, Admin từ tablet, rồi sửa lỗi bố cục, bàn phím, form và độ tương phản WCAG AA đã xác nhận.

Goal 1 đã được kiểm tra trên Chromium với PostgreSQL và thanh toán giả lập. Vitest bao phủ xác nhận hủy, lỗi khi điều kiện thay đổi, quyền manager và trạng thái chờ đối soát.

Goal 2 đối chiếu phạm vi với mục 2.1–2.2. Danh mục phim lọc theo cùng một suất đang mở bán trước khi phân trang và giữ bộ lọc khi khách mở lịch chiếu. Admin và manager đúng rạp có thể hủy suất trước khi chuyển sang trạng thái đang chiếu nếu đã xử lý mọi đơn còn hoạt động. Hủy hàng loạt và hoàn tiền khi suất còn đơn cần quy tắc nghiệp vụ riêng. Phụ thu, món lẻ và màn hình nhật ký không thuộc phần chức năng bắt buộc. Trang combo, bảng giá và log dịch vụ đáp ứng các yêu cầu tương ứng.

Goal 3 đã bổ sung README cho Core và các module còn thiếu. Cả 15 module Core đều có hướng dẫn về chức năng, API, dữ liệu và kiểm thử. OpenAPI của Core, Payment và Notification khớp bộ sinh và qua Redocly. Các thay đổi về xác thực và ví dụ đăng nhập chỉ cập nhật đặc tả của hành vi hiện có.

Goal 4 đã nâng React Router lên 8.5.5 ở Data Mode và dùng `route.lazy` cho các màn khách hàng và Admin. Các màn dùng chung nghiệp vụ có thể tải cùng một module, như lịch chiếu và chọn ghế. Chromium đo các tệp JS và CSS thực sự tải khi mở trang chủ với cache trống trên hai bản build production, với tổng kích thước gzip giảm từ 225,0 KB xuống 178,7 KB. Phép đo không tính ảnh, font và dữ liệu API. Đã xác minh điều hướng trực tiếp và các luồng Playwright của khách hàng và Admin.

Goal 5 bổ sung các ca API cho checkout, thanh toán, tài khoản, lịch chiếu, check-in, roster, báo cáo và chat. Vitest đạt 570/570 ca, gồm tám nhóm tích hợp PostgreSQL chạy trên database riêng. Coverage dòng Core đạt 81,64%. Playwright đạt 19/19 ca và npm audit trả 0 cảnh báo. Số ca theo module, bằng chứng kiểm tra log bằng dữ liệu giả và kết quả rà bundle nằm trong [hướng dẫn kiểm thử](../../docs/testing.md).

Goal 6 đồng bộ tên trợ năng với chữ hiển thị, sửa điều hướng bàn phím cho gợi ý phim và lịch năm, cho phép cuộn bảng và sơ đồ ghế rộng trên tablet, đồng thời tăng độ tương phản viền ô nhập. 120 lượt quét Chromium và axe không phát hiện lỗi tự động hoặc tràn ngang ở cấp trang. Playwright đạt 22/22 ca. Phạm vi, các ca hồi quy và giới hạn xác minh nằm trong [hướng dẫn kiểm thử](../../docs/testing.md#responsive-và-khả-năng-tiếp-cận).
