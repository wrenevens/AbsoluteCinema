import { createBrowserRouter } from 'react-router-dom';
import { adminRoutes } from '@/admin/router';
import { CustomerLayout } from '../layouts/CustomerLayout';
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
  ...adminRoutes,
  {
    path: '*',
    element: placeholder('Không tìm thấy trang', 'Đường dẫn bạn yêu cầu không tồn tại.'),
  },
]);
