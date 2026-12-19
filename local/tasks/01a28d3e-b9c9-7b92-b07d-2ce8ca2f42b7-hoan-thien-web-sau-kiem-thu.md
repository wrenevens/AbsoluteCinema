# Hoàn thiện web sau kiểm thử

Phạm vi dựa trên năm tiêu chí đầu của mục 4.2 trong `.local/requirements.md` và các khoảng trống đã ghi nhận khi nghiệm thu Admin và luồng khách hàng.

- [x] **Goal 1. Thêm thao tác hủy đặt chỗ từ Admin.** Dùng API Core hiện có, xác nhận trước khi hủy, hiển thị điều kiện và phản hồi phù hợp, cập nhật chi tiết đơn và danh sách. Kiểm tra quyền, trạng thái đơn, phản hồi lỗi và dữ liệu sau khi tải lại.
- [ ] **Goal 2. Rà soát chức năng Admin và luồng khách hàng còn thiếu.** Đối chiếu các trang đang chờ API và luồng hủy suất chiếu với phạm vi bắt buộc, rồi hoàn thiện các khoảng trống thuộc phạm vi đó.
- [ ] **Goal 3. Hoàn thiện tài liệu API và module.** Bổ sung README còn thiếu và kiểm tra đặc tả OpenAPI của ba dịch vụ.
- [ ] **Goal 4. Rà soát định tuyến và phân tách bundle.** Đối chiếu phiên bản React Router với yêu cầu, kiểm tra cách nâng cấp phù hợp và tải theo route cho các trang chính.
- [ ] **Goal 5. Bổ sung bằng chứng bảo mật và kiểm thử.** Chạy bộ PostgreSQL trên dữ liệu riêng, đo coverage và bổ sung ca tối thiểu theo module và endpoint chính còn thiếu.
- [ ] **Goal 6. Hoàn thiện responsive và khả năng tiếp cận.** Kiểm tra các trang khách hàng ở 360, 768 và 1280 px, Admin từ tablet, rồi sửa lỗi bố cục, bàn phím, form và độ tương phản WCAG AA đã xác nhận.

Goal 1 đã được kiểm tra trên Chromium với PostgreSQL và thanh toán giả lập. Vitest bao phủ xác nhận hủy, lỗi khi điều kiện thay đổi, quyền manager và trạng thái chờ đối soát. Các goal còn lại chờ chỉ đạo.
