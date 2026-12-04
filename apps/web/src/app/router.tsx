import { createBrowserRouter, Navigate, useLocation } from 'react-router-dom';
import { CustomerLayout } from '../layouts/CustomerLayout';
import { AdminLayout } from '../layouts/AdminLayout';
import { HomePage } from '../pages/HomePage';
import { PlaceholderPage } from '../pages/PlaceholderPage';
import { BookingPage } from '../pages/BookingPage';
import { MovieBookingPage } from '../pages/MovieBookingPage';
import { MovieDetailPage } from '../pages/MovieDetailPage';
import { AccountPage } from '../pages/AccountPage';
import { LoginPage } from '../pages/LoginPage';
import { PaymentResultPage } from '../pages/PaymentResultPage';
import { AuthPage } from '../components/AuthPage';
import { CatalogStatus } from '../components/CatalogStatus';
import { paymentResultPath } from '../features/booking/paymentResult';

const placeholder = (title: string, description: string) => (
  <PlaceholderPage title={title} description={description} />
);
const authLoading = (
  <AuthPage title="Tài khoản">
    <CatalogStatus message="Đang tải trang…" />
  </AuthPage>
);

function CatalogRedirect() {
  const { search } = useLocation();
  return <Navigate replace to={{ pathname: '/', search, hash: '#movie-catalog' }} />;
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <CustomerLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'demo', element: <HomePage /> },
      { path: 'movies', element: <CatalogRedirect /> },
      { path: 'movies/:movieId', element: <MovieDetailPage /> },
      { path: 'movie/:movieId', element: <MovieDetailPage /> },
      { path: 'showtimes', element: <MovieBookingPage step="showtimes" /> },
      { path: 'movie/:movieId/showtimes', element: <MovieBookingPage step="showtimes" /> },
      { path: 'movie/:movieId/seats', element: <MovieBookingPage step="seats" /> },
      { path: 'booking/:showtimeId', element: <MovieBookingPage step="seats" /> },
      { path: paymentResultPath, element: <PaymentResultPage /> },
      { path: 'lookup', element: <BookingPage title="Tra cứu vé" /> },
      { path: 'login', element: <LoginPage /> },
      {
        path: 'register',
        hydrateFallbackElement: authLoading,
        lazy: async () => {
          const { RegisterPage } = await import('../pages/RegisterPage');
          return { Component: RegisterPage };
        },
      },
      {
        path: 'verify-email',
        hydrateFallbackElement: authLoading,
        lazy: async () => {
          const { VerifyEmailPage } = await import('../pages/VerifyEmailPage');
          return { Component: VerifyEmailPage };
        },
      },
      { path: 'account', element: <AccountPage /> },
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
