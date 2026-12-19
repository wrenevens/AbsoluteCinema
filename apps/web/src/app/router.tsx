import {
  createBrowserRouter,
  matchRoutes,
  Navigate,
  useLocation,
  type RouteObject,
} from 'react-router-dom';
import { CustomerLayout } from '../layouts/CustomerLayout';
import { HomePage } from '../pages/HomePage';
import { ErrorPage, RouteErrorPage } from '../pages/ErrorPage';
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

const authLoading = (
  <AuthPage title="Tài khoản">
    <CatalogStatus message="Đang tải trang…" />
  </AuthPage>
);

function CatalogRedirect() {
  const { search } = useLocation();
  return <Navigate replace to={{ pathname: '/', search, hash: '#movie-catalog' }} />;
}

const customerRoutes: RouteObject[] = [
  {
    path: '/',
    element: <CustomerLayout />,
    errorElement: <RouteErrorPage />,
    hydrateFallbackElement: <CatalogStatus message="Đang tải trang…" />,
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
      { path: 'checkout/:showtimeId', element: <MovieBookingPage step="seats" /> },
      { path: paymentResultPath, element: <PaymentResultPage /> },
      { path: 'lookup', element: <BookingPage title="Tra cứu vé" /> },
      { path: 'login', element: <LoginPage /> },
      {
        path: 'chat',
        lazy: async () => ({ Component: (await import('../pages/ChatPage')).ChatPage }),
      },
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
        path: 'account/edit',
        hydrateFallbackElement: authLoading,
        lazy: async () => ({
          Component: (await import('../pages/EditProfilePage')).EditProfilePage,
        }),
      },
      {
        path: 'account/change-password',
        hydrateFallbackElement: authLoading,
        lazy: async () => ({
          Component: (await import('../pages/ChangePasswordPage')).ChangePasswordPage,
        }),
      },
      { path: '401', element: <ErrorPage status={401} /> },
      { path: '403', element: <ErrorPage status={403} /> },
      { path: '404', element: <ErrorPage status={404} /> },
      { path: '500', element: <ErrorPage status={500} /> },
      { path: '503', element: <ErrorPage status={503} /> },
      { path: '*', element: <ErrorPage status={404} /> },
    ],
  },
];

export const router = createBrowserRouter(customerRoutes, {
  async patchRoutesOnNavigation({ path, matches, patch }) {
    if (
      matchRoutes([{ path: '/admin/*' }], path) &&
      !matches.some(({ route }) => route.id === 'admin')
    ) {
      const { adminRoutes } = await import('@/admin/router');
      patch(null, adminRoutes);
    }
  },
});
