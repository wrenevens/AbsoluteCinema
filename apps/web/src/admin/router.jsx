import { Navigate } from 'react-router';
import { CatalogBoundary, useAdminCatalog } from '@/admin/api/catalog-context';
import { RequireBranchScope, RequirePermission, useAuth } from '@/admin/app/auth-context';
import { PERMISSIONS as P } from '@/admin/app/permissions';
import { AdminLayout } from '@/admin/components/layout/admin-layout';
import { ErrorPage, RouteErrorPage } from '@/pages/ErrorPage';

const adminHome = { to: '/admin', label: 'Về trang quản trị' };
const adminLoading = (
  <p role="status" className="p-6">
    Đang tải trang quản trị…
  </p>
);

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

function lazyPage(path, permission, load, exportName, options = {}) {
  const { resources, scope, props, loader, action } = options;
  return {
    path,
    lazy: async () => {
      const route = await load();
      const Page = route[exportName];
      return {
        Component: () => {
          const element = <Page {...props} />;
          const content = scope ? <ScopedCatalog scope={scope}>{element}</ScopedCatalog> : element;
          return (
            <RequirePermission permission={permission}>
              {resources ? (
                <CatalogBoundary key={path} resources={resources}>
                  {content}
                </CatalogBoundary>
              ) : (
                content
              )}
            </RequirePermission>
          );
        },
        ...(loader && { loader: route[loader] }),
        ...(action && { action: route[action] }),
      };
    },
  };
}

function redirect(path, permission, to) {
  return {
    path,
    element: (
      <RequirePermission permission={permission}>
        <Navigate to={to} replace />
      </RequirePermission>
    ),
  };
}

const loadCatalogList = () => import('@/admin/pages/admin/list-pages');
const loadCatalogDetail = () => import('@/admin/pages/admin/detail-pages');
const loadCatalogForm = () => import('@/admin/pages/admin/form-pages');
const loadShowtimes = () => import('@/admin/pages/admin/showtime-pages');
const loadManagement = () => import('@/admin/pages/admin/management-pages');
const loadBookings = () => import('@/admin/pages/admin/booking-pages');
const loadReports = () => import('@/admin/pages/admin/reports-page');

const venues = ['branches', 'rooms'];
const movieCatalog = ['movies', 'genres'];
const screenings = [...venues, 'movies'];
const showtimeRecord = { resources: screenings, loader: 'showtimeCinemaLoader' };
const calendar = { resources: screenings, props: { calendar: true } };

export const adminRoutes = [
  {
    id: 'admin',
    path: '/admin',
    element: <AdminLayout />,
    errorElement: <RouteErrorPage action={adminHome} />,
    hydrateFallbackElement: adminLoading,
    children: [
      { index: true, element: <RoleHome /> },
      lazyPage(
        'dashboard',
        P.DASHBOARD_READ,
        () => import('@/admin/pages/admin/dashboard-page'),
        'default',
        {
          resources: [...venues, ...movieCatalog],
        },
      ),
      lazyPage('movies', P.MOVIE_READ, loadCatalogList, 'MoviesPage', { resources: movieCatalog }),
      lazyPage('movies/:id', P.MOVIE_READ, loadCatalogDetail, 'CatalogDetail', {
        props: { domain: 'movies' },
        resources: movieCatalog,
      }),
      lazyPage('genres', P.GENRE_READ, loadCatalogList, 'GenresPage', { resources: movieCatalog }),
      lazyPage('branches', P.BRANCH_READ, loadCatalogList, 'BranchListPage', { resources: venues }),
      lazyPage('branches/:id', P.BRANCH_READ, loadCatalogDetail, 'CatalogDetail', {
        props: { domain: 'branches' },
        resources: venues,
        scope: 'branch',
      }),
      lazyPage('rooms', P.ROOM_READ, loadCatalogList, 'RoomsPage', { resources: venues }),
      lazyPage('rooms/create', P.ROOM_CREATE, loadCatalogForm, 'CatalogForm', {
        props: { domain: 'rooms' },
        resources: ['branches'],
      }),
      lazyPage('rooms/:id/edit', P.ROOM_UPDATE, loadCatalogForm, 'CatalogForm', {
        props: { domain: 'rooms' },
        resources: venues,
        scope: 'room',
      }),
      lazyPage('rooms/:id', P.ROOM_READ, loadCatalogDetail, 'CatalogDetail', {
        props: { domain: 'rooms' },
        resources: venues,
        scope: 'room',
      }),
      lazyPage(
        'seat-map',
        P.SEAT_MAP_READ,
        () => import('@/admin/pages/admin/seat-map-page'),
        'SeatMapPage',
        {
          resources: venues,
        },
      ),
      lazyPage('showtimes', P.SHOWTIME_READ, loadShowtimes, 'ShowtimesPage', {
        resources: screenings,
      }),
      lazyPage('showtimes/calendar', P.SHOWTIME_READ, loadShowtimes, 'ShowtimesPage', calendar),
      lazyPage(
        'showtimes/calendar/:cinemaId',
        P.SHOWTIME_READ,
        loadShowtimes,
        'ShowtimesPage',
        calendar,
      ),
      lazyPage(
        'showtimes/create',
        P.SHOWTIME_CREATE,
        loadShowtimes,
        'ShowtimeFormPage',
        showtimeRecord,
      ),
      lazyPage(
        'showtimes/:id/edit',
        P.SHOWTIME_UPDATE,
        loadShowtimes,
        'ShowtimeFormPage',
        showtimeRecord,
      ),
      lazyPage(
        'showtimes/:id',
        P.SHOWTIME_READ,
        loadShowtimes,
        'ShowtimeDetailPage',
        showtimeRecord,
      ),
      lazyPage('pricing', P.PRICING_READ, loadCatalogList, 'PricingPage', {
        resources: ['pricingRules'],
      }),
      lazyPage('pricing/:id/edit', P.PRICING_UPDATE, loadCatalogForm, 'CatalogForm', {
        props: { domain: 'pricingRules' },
        resources: ['pricingRules'],
      }),
      lazyPage('concessions/combos', P.CONCESSION_READ, loadManagement, 'CombosPage'),
      lazyPage('customers', P.CUSTOMER_READ, loadManagement, 'UsersPage', {
        props: { customers: true },
        resources: ['branches'],
      }),
      lazyPage('customers/:id/edit', P.CUSTOMER_UPDATE, loadManagement, 'UserFormPage', {
        props: { customers: true },
        resources: ['branches'],
      }),
      redirect('permissions', P.PERMISSION_READ, '/admin/employees'),
      lazyPage('employees', P.EMPLOYEE_READ, loadManagement, 'UsersPage', {
        resources: ['branches'],
      }),
      lazyPage('employees/:id/edit', P.EMPLOYEE_UPDATE, loadManagement, 'UserFormPage', {
        resources: ['branches'],
      }),
      lazyPage(
        'check-in',
        P.TICKET_CHECKIN,
        () => import('@/admin/pages/admin/check-in-page'),
        'CheckInPage',
        {
          resources: ['branches', 'movies'],
        },
      ),
      lazyPage(
        'settings',
        P.SETTINGS_READ,
        () => import('@/admin/pages/admin/booking-policy-form'),
        'BookingPolicyPage',
        {
          action: 'saveBookingPolicy',
        },
      ),
      lazyPage('bookings', P.BOOKING_READ, loadBookings, 'BookingsPage', {
        resources: ['branches'],
      }),
      lazyPage('bookings/:id', P.BOOKING_READ, loadBookings, 'BookingDetailPage', {
        resources: ['branches'],
      }),
      lazyPage(
        'check-in/tickets',
        P.TICKET_CHECKIN_READ,
        () => import('@/admin/pages/admin/ticket-roster-page'),
        'TicketRosterPage',
        {
          resources: screenings,
        },
      ),
      redirect('concessions', P.CONCESSION_READ, 'combos'),
      redirect('reports', P.REPORT_READ, 'summary'),
      lazyPage('reports/revenue', P.REPORT_READ, loadReports, 'ReportsPage', {
        props: { revenue: true },
        resources: ['branches', 'movies'],
      }),
      lazyPage('reports/summary', P.REPORT_READ, loadReports, 'ReportsPage', {
        resources: ['branches', 'movies'],
      }),
      {
        path: '*',
        element: <ErrorPage status={404} action={adminHome} />,
      },
    ],
  },
];
