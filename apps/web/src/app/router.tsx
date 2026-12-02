import { createBrowserRouter } from 'react-router-dom';
import { CustomerLayout } from '../layouts/CustomerLayout';
import { AdminLayout } from '../layouts/AdminLayout';
import { HomePage } from '../pages/HomePage';
import { PlaceholderPage } from '../pages/PlaceholderPage';
import { BookingPage } from '../pages/BookingPage';

const placeholder = (title: string, description: string) => (
  <PlaceholderPage title={title} description={description} />
);

export const router = createBrowserRouter([
  {
    path: '/',
    element: <CustomerLayout />,
    children: [
      { index: true, element: <HomePage /> },
      {
        path: 'movies',
        element: placeholder(
          'Phim đang chiếu',
          'Danh sách phim và bộ lọc sẽ được phát triển tại đây.',
        ),
      },
      {
        path: 'movies/:movieId',
        element: placeholder('Chi tiết phim', 'Thông tin phim, trailer và lịch chiếu.'),
      },
      {
        path: 'showtimes',
        element: placeholder('Lịch chiếu', 'Tìm suất chiếu theo rạp, ngày và định dạng.'),
      },
      { path: 'booking/:showtimeId', element: <BookingPage /> },
      {
        path: 'lookup',
        element: placeholder('Tra cứu vé', 'Tra cứu bằng mã đặt chỗ, không cần đăng nhập.'),
      },
      {
        path: 'login',
        element: placeholder('Đăng nhập', 'Biểu mẫu xác thực tài khoản sẽ được bổ sung.'),
      },
      {
        path: 'register',
        element: placeholder('Đăng ký', 'Biểu mẫu đăng ký và xác thực email sẽ được bổ sung.'),
      },
      {
        path: 'account',
        element: placeholder('Tài khoản của tôi', 'Lịch sử đặt vé và thông tin hồ sơ.'),
      },
    ],
  },
  {
    path: '/admin',
    element: <AdminLayout />,
    children: [
      {
        index: true,
        element: placeholder('Tổng quan', 'Khu vực dashboard dành cho quản trị và quản lý rạp.'),
      },
      {
        path: 'movies',
        element: placeholder('Quản lý phim', 'CRUD phim, thể loại và thông tin chi tiết.'),
      },
      {
        path: 'cinemas',
        element: placeholder('Quản lý cụm rạp', 'Cụm rạp, phòng chiếu và sơ đồ ghế.'),
      },
      {
        path: 'showtimes',
        element: placeholder('Quản lý suất chiếu', 'Lập lịch và mở bán suất chiếu.'),
      },
      {
        path: 'bookings',
        element: placeholder('Quản lý đặt vé', 'Theo dõi booking và trạng thái thanh toán.'),
      },
      { path: 'reports', element: placeholder('Báo cáo', 'Doanh thu, vé bán và tỉ lệ lấp đầy.') },
    ],
  },
]);
