import {
  createBrowserRouter,
  matchRoutes,
  Navigate,
  useLocation,
  type RouteObject,
} from 'react-router';
import { CustomerLayout } from '../layouts/CustomerLayout';
import { ErrorPage, RouteErrorPage } from '../pages/ErrorPage';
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

const loadHomePage = () =>
  import('../pages/HomePage').then(({ HomePage }) => ({ Component: HomePage }));
const loadMovieDetail = () =>
  import('../pages/MovieDetailPage').then(({ MovieDetailPage }) => ({
    Component: MovieDetailPage,
  }));
const loadShowtimes = () =>
  import('../pages/MovieBookingPage').then(({ MovieBookingPage }) => ({
    Component: () => <MovieBookingPage step="showtimes" />,
  }));
const loadSeats = () =>
  import('../pages/MovieBookingPage').then(({ MovieBookingPage }) => ({
    Component: () => <MovieBookingPage step="seats" />,
  }));

const customerRoutes: RouteObject[] = [
  {
    path: '/',
    element: <CustomerLayout />,
    errorElement: <RouteErrorPage />,
    hydrateFallbackElement: <CatalogStatus message="Đang tải trang…" />,
    children: [
      { index: true, lazy: loadHomePage },
      { path: 'demo', lazy: loadHomePage },
      { path: 'movies', element: <CatalogRedirect /> },
      { path: 'movies/:movieId', lazy: loadMovieDetail },
      { path: 'movie/:movieId', lazy: loadMovieDetail },
      { path: 'showtimes', lazy: loadShowtimes },
      { path: 'movie/:movieId/showtimes', lazy: loadShowtimes },
      { path: 'movie/:movieId/seats', lazy: loadSeats },
      { path: 'booking/:showtimeId', lazy: loadSeats },
      { path: 'checkout/:showtimeId', lazy: loadSeats },
      {
        path: paymentResultPath,
        lazy: async () => ({
          Component: (await import('../pages/PaymentResultPage')).PaymentResultPage,
        }),
      },
      {
        path: 'lookup',
        lazy: async () => {
          const { BookingPage } = await import('../pages/BookingPage');
          return { Component: () => <BookingPage title="Tra cứu vé" /> };
        },
      },
      {
        path: 'login',
        lazy: async () => ({ Component: (await import('../pages/LoginPage')).LoginPage }),
      },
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
      {
        path: 'account',
        lazy: async () => ({ Component: (await import('../pages/AccountPage')).AccountPage }),
      },
      {
        path: 'account/bookings',
        lazy: async () => ({
          Component: (await import('../pages/BookingHistoryPage')).BookingHistoryPage,
        }),
      },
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
