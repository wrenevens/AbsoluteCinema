import { lazy, Suspense } from 'react';
import { Navigate } from 'react-router-dom';
import { CatalogBoundary, useAdminCatalog } from '@/admin/api/catalog-context';
import { RequireBranchScope, RequirePermission, useAuth } from '@/admin/app/auth-context';
import { PERMISSIONS as P } from '@/admin/app/permissions';
import { AdminLayout } from '@/admin/components/layout/admin-layout';
import { Card } from '@/admin/components/ui/card';
import { DetailTemplate } from '@/admin/templates';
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
  showtimeCinemaLoader,
  ShowtimeDetailPage,
  ShowtimeFormPage,
  ShowtimesPage,
} from '@/admin/pages/admin/showtime-pages';
import { CombosPage, UserFormPage, UsersPage } from '@/admin/pages/admin/management-pages';
import { CheckInPage } from '@/admin/pages/admin/check-in-page';
import { BookingDetailPage, BookingsPage } from '@/admin/pages/admin/booking-pages';
import { TicketRosterPage } from '@/admin/pages/admin/ticket-roster-page';
import { ReportsPage } from '@/admin/pages/admin/reports-page';
import { BookingPolicyForm, saveBookingPolicy } from '@/admin/pages/admin/booking-policy-form';
import { ErrorPage, RouteErrorPage } from '@/pages/ErrorPage';

const adminHome = { to: '/admin', label: 'Về trang quản trị' };
const adminLoading = (
  <p role="status" className="p-6">
    Đang tải trang quản trị…
  </p>
);
const DashboardPage = lazy(() => import('@/admin/pages/admin/dashboard-page'));

function RoleHome() {
  const { defaultPath } = useAuth();
  return <Navigate to={defaultPath} replace />;
}

function ScopedCatalog({ scope, children }) {
  const { branches, rooms } = useAdminCatalog();
  return (
    <RequireBranchScope resource={scope} branches={branches} rooms={rooms}>
      {children}
    </RequireBranchScope>
  );
}

function page(path, permission, element, resources, scope) {
  const content = scope ? <ScopedCatalog scope={scope}>{element}</ScopedCatalog> : element;
  return {
    path,
    element: (
      <RequirePermission permission={permission}>
        {resources ? (
          <CatalogBoundary key={path} resources={resources}>
            {content}
          </CatalogBoundary>
        ) : (
          content
        )}
      </RequirePermission>
    ),
  };
}

const venues = ['branches', 'rooms'];
const movieCatalog = ['movies', 'genres'];
const screenings = [...venues, 'movies'];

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
    id: 'admin',
    path: '/admin',
    element: <AdminLayout />,
    errorElement: <RouteErrorPage action={adminHome} />,
    hydrateFallbackElement: adminLoading,
    children: [
      { index: true, element: <RoleHome /> },
      page(
        'dashboard',
        P.DASHBOARD_READ,
        <Suspense fallback={adminLoading}>
          <DashboardPage />
        </Suspense>,
        [...venues, ...movieCatalog],
      ),
      page('movies', P.MOVIE_READ, <MoviesPage />, movieCatalog),
      page('movies/:id', P.MOVIE_READ, <CatalogDetail domain="movies" />, movieCatalog),
      page('genres', P.GENRE_READ, <GenresPage />, movieCatalog),
      page('branches', P.BRANCH_READ, <BranchListPage />, venues),
      page('branches/:id', P.BRANCH_READ, <CatalogDetail domain="branches" />, venues, 'branch'),
      page('rooms', P.ROOM_READ, <RoomsPage />, venues),
      page('rooms/create', P.ROOM_CREATE, <CatalogForm domain="rooms" />, ['branches']),
      page('rooms/:id/edit', P.ROOM_UPDATE, <CatalogForm domain="rooms" />, venues, 'room'),
      page('rooms/:id', P.ROOM_READ, <CatalogDetail domain="rooms" />, venues, 'room'),
      {
        path: 'seat-map',
        lazy: async () => {
          const { SeatMapPage } = await import('@/admin/pages/admin/seat-map-page');
          return {
            Component: () => (
              <RequirePermission permission={P.SEAT_MAP_READ}>
                <CatalogBoundary resources={venues}>
                  <SeatMapPage />
                </CatalogBoundary>
              </RequirePermission>
            ),
          };
        },
      },
      page('showtimes', P.SHOWTIME_READ, <ShowtimesPage />, screenings),
      page(
        'showtimes/calendar',
        P.SHOWTIME_READ,
        <ShowtimesPage key="calendar" calendar />,
        screenings,
      ),
      page(
        'showtimes/calendar/:cinemaId',
        P.SHOWTIME_READ,
        <ShowtimesPage key="calendar" calendar />,
        screenings,
      ),
      {
        ...page('showtimes/create', P.SHOWTIME_CREATE, <ShowtimeFormPage />, screenings),
        loader: showtimeCinemaLoader,
      },
      {
        ...page('showtimes/:id/edit', P.SHOWTIME_UPDATE, <ShowtimeFormPage />, screenings),
        loader: showtimeCinemaLoader,
      },
      {
        ...page('showtimes/:id', P.SHOWTIME_READ, <ShowtimeDetailPage />, screenings),
        loader: showtimeCinemaLoader,
      },
      page('pricing', P.PRICING_READ, <PricingPage />, ['pricingRules']),
      page('pricing/:id/edit', P.PRICING_UPDATE, <CatalogForm domain="pricingRules" />, [
        'pricingRules',
      ]),
      page('concessions/combos', P.CONCESSION_READ, <CombosPage />),
      page('customers', P.CUSTOMER_READ, <UsersPage key="customers" customers />, ['branches']),
      page('customers/:id/edit', P.CUSTOMER_UPDATE, <UserFormPage customers />, ['branches']),
      page('permissions', P.PERMISSION_READ, <Navigate to="/admin/employees" replace />),
      page('employees', P.EMPLOYEE_READ, <UsersPage key="employees" />, ['branches']),
      page('employees/:id/edit', P.EMPLOYEE_UPDATE, <UserFormPage />, ['branches']),
      page('check-in', P.TICKET_CHECKIN, <CheckInPage />, ['branches', 'movies']),
      {
        ...page(
          'settings',
          P.SETTINGS_READ,
          <DetailTemplate title="Chính sách hủy vé">
            <Card className="max-w-2xl p-5">
              <BookingPolicyForm />
            </Card>
          </DetailTemplate>,
        ),
        action: saveBookingPolicy,
      },
      page('bookings', P.BOOKING_READ, <BookingsPage />, ['branches']),
      page('bookings/:id', P.BOOKING_READ, <BookingDetailPage />, ['branches']),
      page('check-in/tickets', P.TICKET_CHECKIN_READ, <TicketRosterPage />, screenings),
      unavailable('surcharges/*', P.PRICING_READ, 'Phụ thu'),
      unavailable('concessions/*', P.CONCESSION_READ, 'Sản phẩm bắp nước'),
      page('reports', P.REPORT_READ, <Navigate to="summary" replace />),
      page('reports/revenue', P.REPORT_READ, <ReportsPage revenue />, ['branches', 'movies']),
      page('reports/summary', P.REPORT_READ, <ReportsPage />, ['branches', 'movies']),
      unavailable('audit-logs', P.AUDIT_READ, 'Nhật ký hệ thống'),
      {
        path: '*',
        element: <ErrorPage status={404} action={adminHome} />,
      },
    ],
  },
];
