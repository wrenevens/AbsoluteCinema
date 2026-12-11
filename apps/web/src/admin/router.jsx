import { Navigate } from 'react-router-dom';
import { RequireBranchScope, RequirePermission, useAuth } from '@/admin/app/auth-context';
import { PERMISSIONS as P } from '@/admin/app/permissions';
import { AdminLayout } from '@/admin/components/layout/admin-layout';
import { Card } from '@/admin/components/ui/card';
import { DetailTemplate } from '@/admin/templates';
import DashboardPage from '@/admin/pages/admin/dashboard-page';
import { CatalogDetail } from '@/admin/pages/admin/detail-pages';
import { CatalogForm } from '@/admin/pages/admin/form-pages';
import {
  BranchListPage,
  GenresPage,
  MoviesPage,
  PricingPage,
  RoomsPage,
} from '@/admin/pages/admin/list-pages';
import {
  ShowtimeDetailPage,
  ShowtimeFormPage,
  ShowtimesPage,
} from '@/admin/pages/admin/showtime-pages';
import {
  ComboFormPage,
  CombosPage,
  UserFormPage,
  UsersPage,
} from '@/admin/pages/admin/management-pages';
import { CheckInPage } from '@/admin/pages/admin/check-in-page';
import { BookingDetailPage, BookingsPage } from '@/admin/pages/admin/booking-pages';
import { TicketRosterPage } from '@/admin/pages/admin/ticket-roster-page';
import { ReportsPage } from '@/admin/pages/admin/reports-page';
import { BookingPolicyForm } from '@/admin/pages/admin/booking-policy-form';
import { ErrorPage, RouteErrorPage } from '@/pages/ErrorPage';

const adminHome = { to: '/admin', label: 'Về trang quản trị' };

function RoleHome() {
  const { defaultPath } = useAuth();
  return <Navigate to={defaultPath} replace />;
}

function page(path, permission, element, scope) {
  return {
    path,
    element: (
      <RequirePermission permission={permission}>
        {scope ? <RequireBranchScope resource={scope}>{element}</RequireBranchScope> : element}
      </RequirePermission>
    ),
  };
}

function unavailable(
  path,
  permission,
  title,
  description = 'Chức năng này đang chờ API quản trị từ Core.',
) {
  return page(
    path,
    permission,
    <DetailTemplate title={title} description={description} backTo="/admin" />,
  );
}

export const adminRoutes = [
  {
    path: '/admin',
    element: <AdminLayout />,
    errorElement: <RouteErrorPage action={adminHome} />,
    hydrateFallbackElement: (
      <p role="status" className="p-6">
        Đang tải trang quản trị…
      </p>
    ),
    children: [
      { index: true, element: <RoleHome /> },
      page('dashboard', P.DASHBOARD_READ, <DashboardPage />),
      page('movies', P.MOVIE_READ, <MoviesPage />),
      page('movies/create', P.MOVIE_CREATE, <CatalogForm domain="movies" />),
      page('movies/:id/edit', P.MOVIE_UPDATE, <CatalogForm domain="movies" />),
      page('movies/:id', P.MOVIE_READ, <CatalogDetail domain="movies" />),
      page('genres', P.GENRE_READ, <GenresPage />),
      page('genres/create', P.GENRE_CREATE, <CatalogForm domain="genres" />),
      page('genres/:id/edit', P.GENRE_UPDATE, <CatalogForm domain="genres" />),
      page('branches', P.BRANCH_READ, <BranchListPage />),
      page('branches/create', P.BRANCH_CREATE, <CatalogForm domain="branches" />),
      page('branches/:id/edit', P.BRANCH_UPDATE, <CatalogForm domain="branches" />, 'branch'),
      page('branches/:id', P.BRANCH_READ, <CatalogDetail domain="branches" />, 'branch'),
      page('rooms', P.ROOM_READ, <RoomsPage />),
      page('rooms/create', P.ROOM_CREATE, <CatalogForm domain="rooms" />),
      page('rooms/:id/edit', P.ROOM_UPDATE, <CatalogForm domain="rooms" />, 'room'),
      page('rooms/:id', P.ROOM_READ, <CatalogDetail domain="rooms" />, 'room'),
      {
        path: 'seat-map',
        lazy: async () => {
          const { SeatMapPage } = await import('@/admin/pages/admin/seat-map-page');
          return {
            Component: () => (
              <RequirePermission permission={P.SEAT_MAP_READ}>
                <SeatMapPage />
              </RequirePermission>
            ),
          };
        },
      },
      page('showtimes', P.SHOWTIME_READ, <ShowtimesPage />),
      page('showtimes/calendar', P.SHOWTIME_READ, <ShowtimesPage key="calendar" calendar />),
      page(
        'showtimes/calendar/:cinemaId',
        P.SHOWTIME_READ,
        <ShowtimesPage key="calendar" calendar />,
      ),
      page('showtimes/create', P.SHOWTIME_CREATE, <ShowtimeFormPage />),
      page('showtimes/:id/edit', P.SHOWTIME_UPDATE, <ShowtimeFormPage />),
      page('showtimes/:id', P.SHOWTIME_READ, <ShowtimeDetailPage />),
      page('pricing', P.PRICING_READ, <PricingPage />),
      page('pricing/:id/edit', P.PRICING_UPDATE, <CatalogForm domain="pricingRules" />),
      page('concessions/combos', P.CONCESSION_READ, <CombosPage />),
      page('concessions/combos/create', P.CONCESSION_CREATE, <ComboFormPage />),
      page('concessions/combos/:id/edit', P.CONCESSION_UPDATE, <ComboFormPage />),
      page('customers', P.CUSTOMER_READ, <UsersPage key="customers" customers />),
      page('customers/:id/edit', P.CUSTOMER_UPDATE, <UserFormPage customers />),
      page('permissions', P.PERMISSION_READ, <Navigate to="/admin/employees" replace />),
      page('employees', P.EMPLOYEE_READ, <UsersPage key="employees" />),
      page('employees/:id/edit', P.EMPLOYEE_UPDATE, <UserFormPage />),
      page('check-in', P.TICKET_CHECKIN, <CheckInPage />),
      page(
        'settings',
        P.SETTINGS_READ,
        <DetailTemplate title="Chính sách hủy vé">
          <Card className="max-w-2xl p-5">
            <BookingPolicyForm />
          </Card>
        </DetailTemplate>,
      ),
      page('bookings', P.BOOKING_READ, <BookingsPage />),
      page('bookings/:id', P.BOOKING_READ, <BookingDetailPage />),
      page('check-in/tickets', P.TICKET_CHECKIN_READ, <TicketRosterPage />),
      unavailable('surcharges/*', P.PRICING_READ, 'Phụ thu'),
      unavailable('concessions/*', P.CONCESSION_READ, 'Sản phẩm bắp nước'),
      page('reports', P.REPORT_READ, <Navigate to="summary" replace />),
      page('reports/revenue', P.REPORT_READ, <ReportsPage revenue />),
      page('reports/summary', P.REPORT_READ, <ReportsPage />),
      unavailable('audit-logs', P.AUDIT_READ, 'Nhật ký hệ thống'),
      {
        path: '*',
        element: <ErrorPage status={404} action={adminHome} />,
      },
    ],
  },
];
