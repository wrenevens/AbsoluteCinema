import { Navigate } from 'react-router-dom';
import { RequireBranchScope, RequirePermission, useAuth } from '@/admin/app/auth-context';
import { PERMISSIONS } from '@/admin/app/permissions';
import { AdminLayout } from '@/admin/components/layout/admin-layout';
import DashboardPage from '@/admin/pages/admin/dashboard-page';
import { ErrorPage, RouteErrorPage } from '@/pages/ErrorPage';
import {
  BookingDetailPage,
  BranchDetailPage,
  MovieDetailPage,
  RoomDetailPage,
  ShowtimeDetailPage,
} from '@/admin/pages/admin/detail-pages';
import {
  BranchFormPage,
  ComboFormPage,
  ConcessionFormPage,
  CustomerFormPage,
  EmployeeFormPage,
  GenreFormPage,
  MovieFormPage,
  PricingFormPage,
  RoomFormPage,
  ShowtimeFormPage,
  SurchargeFormPage,
} from '@/admin/pages/admin/form-pages';
import {
  AuditLogsPage,
  BookingsPage,
  BranchListPage,
  CombosPage,
  ConcessionsPage,
  CustomersPage,
  EmployeesPage,
  GenresPage,
  MoviesPage,
  PricingPage,
  RoomsPage,
  ShowtimesPage,
  SurchargesPage,
  TicketQueuePage,
} from '@/admin/pages/admin/list-pages';
import {
  CheckInPage,
  PermissionsPage,
  RevenueReportPage,
  SeatMapPage,
  SettingsPage,
  ShowtimeCalendarRouterPage,
  SummaryReportPage,
} from '@/admin/pages/admin/special-pages';

const guard = (permission, element) => (
  <RequirePermission permission={permission}>{element}</RequirePermission>
);

const scopedGuard = (permission, resource, element) =>
  guard(permission, <RequireBranchScope resource={resource}>{element}</RequireBranchScope>);

const adminHome = { to: '/admin', label: 'Về trang quản trị' };

function RoleHome() {
  const { defaultPath } = useAuth();
  return <Navigate to={defaultPath} replace />;
}

export const adminRoutes = [
  {
    path: '/admin',
    element: <AdminLayout />,
    errorElement: <RouteErrorPage action={adminHome} />,
    children: [
      { index: true, element: <RoleHome /> },

      // Tổng quan
      {
        path: 'dashboard',
        element: guard(PERMISSIONS.DASHBOARD_READ, <DashboardPage />),
      },

      // Phim & thể loại
      {
        path: 'movies',
        element: guard(PERMISSIONS.MOVIE_READ, <MoviesPage />),
      },
      {
        path: 'movies/create',
        element: guard(PERMISSIONS.MOVIE_CREATE, <MovieFormPage />),
      },
      {
        path: 'movies/:id/edit',
        element: guard(PERMISSIONS.MOVIE_UPDATE, <MovieFormPage />),
      },
      {
        path: 'movies/:id',
        element: guard(PERMISSIONS.MOVIE_READ, <MovieDetailPage />),
      },
      {
        path: 'genres',
        element: guard(PERMISSIONS.GENRE_READ, <GenresPage />),
      },
      {
        path: 'genres/create',
        element: guard(PERMISSIONS.GENRE_CREATE, <GenreFormPage />),
      },
      {
        path: 'genres/:id/edit',
        element: guard(PERMISSIONS.GENRE_UPDATE, <GenreFormPage />),
      },

      // Cụm rạp & phòng chiếu
      {
        path: 'branches',
        element: guard(PERMISSIONS.BRANCH_READ, <BranchListPage />),
      },
      {
        path: 'branches/create',
        element: guard(PERMISSIONS.BRANCH_CREATE, <BranchFormPage />),
      },
      {
        path: 'branches/:id/edit',
        element: scopedGuard(PERMISSIONS.BRANCH_UPDATE, 'branch', <BranchFormPage />),
      },
      {
        path: 'branches/:id',
        element: scopedGuard(PERMISSIONS.BRANCH_READ, 'branch', <BranchDetailPage />),
      },
      {
        path: 'rooms',
        element: guard(PERMISSIONS.ROOM_READ, <RoomsPage />),
      },
      {
        path: 'rooms/create',
        element: guard(PERMISSIONS.ROOM_CREATE, <RoomFormPage />),
      },
      {
        path: 'rooms/:id/edit',
        element: scopedGuard(PERMISSIONS.ROOM_UPDATE, 'room', <RoomFormPage />),
      },
      {
        path: 'rooms/:id',
        element: scopedGuard(PERMISSIONS.ROOM_READ, 'room', <RoomDetailPage />),
      },
      {
        path: 'seat-map',
        element: guard(PERMISSIONS.SEAT_MAP_READ, <SeatMapPage />),
      },

      // Suất chiếu
      {
        path: 'showtimes',
        element: guard(PERMISSIONS.SHOWTIME_READ, <ShowtimesPage />),
      },
      {
        path: 'showtimes/calendar',
        element: guard(PERMISSIONS.SHOWTIME_READ, <ShowtimeCalendarRouterPage />),
      },
      {
        path: 'showtimes/calendar/:branchId',
        element: guard(PERMISSIONS.SHOWTIME_READ, <ShowtimeCalendarRouterPage />),
      },
      {
        path: 'showtimes/create',
        element: guard(PERMISSIONS.SHOWTIME_CREATE, <ShowtimeFormPage />),
      },
      {
        path: 'showtimes/:id/edit',
        element: scopedGuard(PERMISSIONS.SHOWTIME_UPDATE, 'showtime', <ShowtimeFormPage />),
      },
      {
        path: 'showtimes/:id',
        element: scopedGuard(PERMISSIONS.SHOWTIME_READ, 'showtime', <ShowtimeDetailPage />),
      },

      // Giá vé
      {
        path: 'pricing',
        element: guard(PERMISSIONS.PRICING_READ, <PricingPage />),
      },
      {
        path: 'pricing/create',
        element: guard(PERMISSIONS.PRICING_CREATE, <PricingFormPage />),
      },
      {
        path: 'pricing/:id/edit',
        element: guard(PERMISSIONS.PRICING_UPDATE, <PricingFormPage />),
      },
      {
        path: 'surcharges',
        element: guard(PERMISSIONS.PRICING_READ, <SurchargesPage />),
      },
      {
        path: 'surcharges/create',
        element: guard(PERMISSIONS.PRICING_CREATE, <SurchargeFormPage />),
      },
      {
        path: 'surcharges/:id/edit',
        element: guard(PERMISSIONS.PRICING_UPDATE, <SurchargeFormPage />),
      },

      // Đặt vé & soát vé
      {
        path: 'bookings',
        element: guard(PERMISSIONS.BOOKING_READ, <BookingsPage />),
      },
      {
        path: 'bookings/:id',
        element: scopedGuard(PERMISSIONS.BOOKING_READ, 'booking', <BookingDetailPage />),
      },
      {
        path: 'check-in',
        element: guard(PERMISSIONS.TICKET_CHECKIN_READ, <CheckInPage />),
      },
      {
        path: 'check-in/tickets',
        element: guard(PERMISSIONS.TICKET_CHECKIN_READ, <TicketQueuePage />),
      },

      // Bắp nước
      {
        path: 'concessions',
        element: guard(PERMISSIONS.CONCESSION_READ, <ConcessionsPage />),
      },
      {
        path: 'concessions/combos',
        element: guard(PERMISSIONS.CONCESSION_READ, <CombosPage />),
      },
      {
        path: 'concessions/create',
        element: guard(PERMISSIONS.CONCESSION_CREATE, <ConcessionFormPage />),
      },
      {
        path: 'concessions/:id/edit',
        element: guard(PERMISSIONS.CONCESSION_UPDATE, <ConcessionFormPage />),
      },
      {
        path: 'concessions/combos/create',
        element: guard(PERMISSIONS.CONCESSION_CREATE, <ComboFormPage />),
      },
      {
        path: 'concessions/combos/:id/edit',
        element: guard(PERMISSIONS.CONCESSION_UPDATE, <ComboFormPage />),
      },

      // Người dùng
      {
        path: 'customers',
        element: guard(PERMISSIONS.CUSTOMER_READ, <CustomersPage />),
      },
      {
        path: 'customers/create',
        element: guard(PERMISSIONS.CUSTOMER_CREATE, <CustomerFormPage />),
      },
      {
        path: 'customers/:id/edit',
        element: guard(PERMISSIONS.CUSTOMER_UPDATE, <CustomerFormPage />),
      },
      {
        path: 'employees',
        element: guard(PERMISSIONS.EMPLOYEE_READ, <EmployeesPage />),
      },
      {
        path: 'employees/create',
        element: guard(PERMISSIONS.EMPLOYEE_CREATE, <EmployeeFormPage />),
      },
      {
        path: 'employees/:id/edit',
        element: guard(PERMISSIONS.EMPLOYEE_UPDATE, <EmployeeFormPage />),
      },
      {
        path: 'permissions',
        element: guard(PERMISSIONS.PERMISSION_READ, <PermissionsPage />),
      },

      // Báo cáo
      {
        path: 'reports/revenue',
        element: guard(PERMISSIONS.REPORT_READ, <RevenueReportPage />),
      },
      {
        path: 'reports/summary',
        element: guard(PERMISSIONS.REPORT_READ, <SummaryReportPage />),
      },

      // Hệ thống
      {
        path: 'audit-logs',
        element: guard(PERMISSIONS.AUDIT_READ, <AuditLogsPage />),
      },
      {
        path: 'settings',
        element: guard(PERMISSIONS.SETTINGS_READ, <SettingsPage />),
      },
      { path: '*', element: <ErrorPage status={404} action={adminHome} /> },
    ],
  },
];
