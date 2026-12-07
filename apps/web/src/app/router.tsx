import { createBrowserRouter, Navigate, useLocation } from 'react-router-dom';
import { adminRoutes } from '@/admin/router';
import { CustomerLayout } from '../layouts/CustomerLayout';
import { HomePage } from '../pages/HomePage';
import { PlaceholderPage } from '../pages/PlaceholderPage';
import { BookingPage } from '../pages/BookingPage';
import { MovieBookingPage } from '../pages/MovieBookingPage';
import { MovieDetailPage } from '../pages/MovieDetailPage';
import { AccountPage } from '../pages/AccountPage';
import { BookingHistoryPage } from '../pages/BookingHistoryPage';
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
        path: 'forgot-password',
        hydrateFallbackElement: authLoading,
        lazy: async () => ({
          Component: (await import('../pages/ForgotPasswordPage')).ForgotPasswordPage,
        }),
      },
      {
        path: 'reset-password',
        hydrateFallbackElement: authLoading,
        lazy: async () => ({
          Component: (await import('../pages/ResetPasswordPage')).ResetPasswordPage,
        }),
      },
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
      { path: 'account/bookings', element: <BookingHistoryPage /> },
      {
        path: 'account/change-password',
        hydrateFallbackElement: authLoading,
        lazy: async () => ({
          Component: (await import('../pages/ChangePasswordPage')).ChangePasswordPage,
        }),
      },
    ],
  },
  ...adminRoutes,
  {
    path: '*',
    element: placeholder('Không tìm thấy trang', 'Đường dẫn bạn yêu cầu không tồn tại.'),
  },
]);
