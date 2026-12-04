import {
  Armchair,
  BarChart3,
  Building2,
  CalendarDays,
  DoorOpen,
  Film,
  LayoutDashboard,
  Popcorn,
  Receipt,
  ScanLine,
  ScrollText,
  Settings,
  ShieldCheck,
  Tags,
  Ticket,
  UserRound,
  Users,
  Wallet,
} from 'lucide-react';
import { PERMISSIONS } from '@/admin/app/permissions';

/**
 * One navigation tree for Admin, Manager and Staff.
 * Items are filtered by permission in AdminLayout.
 */
export const navigationGroups = [
  {
    label: 'Tổng quan',
    items: [
      {
        label: 'Dashboard',
        to: '/admin/dashboard',
        icon: LayoutDashboard,
        permission: PERMISSIONS.DASHBOARD_READ,
      },
    ],
  },
  {
    label: 'Quản lý nội dung',
    items: [
      {
        label: 'Phim',
        to: '/admin/movies',
        icon: Film,
        badge: '12',
        permission: PERMISSIONS.MOVIE_READ,
      },
      {
        label: 'Thể loại phim',
        to: '/admin/genres',
        icon: Tags,
        permission: PERMISSIONS.GENRE_READ,
      },
    ],
  },
  {
    label: 'Quản lý rạp',
    items: [
      {
        label: 'Cụm rạp',
        to: '/admin/branches',
        icon: Building2,
        badge: '5',
        permission: PERMISSIONS.BRANCH_READ,
      },
      {
        label: 'Phòng chiếu',
        to: '/admin/rooms',
        icon: DoorOpen,
        permission: PERMISSIONS.ROOM_READ,
      },
      {
        label: 'Sơ đồ ghế',
        to: '/admin/seat-map',
        icon: Armchair,
        permission: PERMISSIONS.SEAT_MAP_READ,
      },
    ],
  },
  {
    label: 'Vận hành',
    items: [
      {
        label: 'Suất chiếu',
        to: '/admin/showtimes',
        icon: Ticket,
        permission: PERMISSIONS.SHOWTIME_READ,
      },
      {
        label: 'Lịch chiếu',
        to: '/admin/showtimes/calendar',
        icon: CalendarDays,
        permission: PERMISSIONS.SHOWTIME_READ,
      },
      {
        label: 'Đặt vé',
        to: '/admin/bookings',
        icon: Receipt,
        permission: PERMISSIONS.BOOKING_READ,
      },
      {
        label: 'Soát vé',
        to: '/admin/check-in',
        icon: ScanLine,
        permission: PERMISSIONS.TICKET_CHECKIN_READ,
      },
      {
        label: 'Vé & check-in',
        to: '/admin/check-in/tickets',
        icon: Ticket,
        permission: PERMISSIONS.TICKET_CHECKIN_READ,
      },
      {
        label: 'Bắp nước & Combo',
        to: '/admin/concessions',
        icon: Popcorn,
        children: [
          {
            label: 'Sản phẩm',
            to: '/admin/concessions',
            permission: PERMISSIONS.CONCESSION_READ,
          },
          {
            label: 'Combo',
            to: '/admin/concessions/combos',
            permission: PERMISSIONS.CONCESSION_READ,
          },
        ],
        permission: PERMISSIONS.CONCESSION_READ,
      },
    ],
  },
  {
    label: 'Kinh doanh',
    items: [
      {
        label: 'Bảng giá vé',
        to: '/admin/pricing',
        icon: Wallet,
        permission: PERMISSIONS.PRICING_READ,
      },
      {
        label: 'Phụ thu',
        to: '/admin/surcharges',
        icon: Receipt,
        permission: PERMISSIONS.PRICING_READ,
      },
      {
        label: 'Báo cáo doanh thu',
        to: '/admin/reports/revenue',
        icon: BarChart3,
        permission: PERMISSIONS.REPORT_READ,
      },
      {
        label: 'Báo cáo tổng hợp',
        to: '/admin/reports/summary',
        icon: BarChart3,
        permission: PERMISSIONS.REPORT_READ,
      },
    ],
  },
  {
    label: 'Người dùng',
    items: [
      {
        label: 'Khách hàng',
        to: '/admin/customers',
        icon: Users,
        permission: PERMISSIONS.CUSTOMER_READ,
      },
      {
        label: 'Nhân viên',
        to: '/admin/employees',
        icon: UserRound,
        permission: PERMISSIONS.EMPLOYEE_READ,
      },
      {
        label: 'Phân quyền',
        to: '/admin/permissions',
        icon: ShieldCheck,
        permission: PERMISSIONS.PERMISSION_READ,
      },
    ],
  },
  {
    label: 'Hệ thống',
    items: [
      {
        label: 'Nhật ký hoạt động',
        to: '/admin/audit-logs',
        icon: ScrollText,
        permission: PERMISSIONS.AUDIT_READ,
      },
      {
        label: 'Cài đặt',
        to: '/admin/settings',
        icon: Settings,
        permission: PERMISSIONS.SETTINGS_READ,
      },
    ],
  },
];

const routeMeta = [
  { pattern: /^\/admin\/dashboard\/?$/, title: 'Dashboard', group: 'Tổng quan' },
  { pattern: /^\/admin\/movies\/?$/, title: 'Phim', group: 'Quản lý nội dung' },
  { pattern: /^\/admin\/movies\/create\/?$/, title: 'Thêm phim', group: 'Quản lý nội dung' },
  {
    pattern: /^\/admin\/movies\/[^/]+\/edit\/?$/,
    title: 'Chỉnh sửa phim',
    group: 'Quản lý nội dung',
  },
  { pattern: /^\/admin\/movies\/[^/]+\/?$/, title: 'Chi tiết phim', group: 'Quản lý nội dung' },
  { pattern: /^\/admin\/genres\/?$/, title: 'Thể loại phim', group: 'Quản lý nội dung' },
  { pattern: /^\/admin\/genres\/create\/?$/, title: 'Thêm thể loại', group: 'Quản lý nội dung' },
  {
    pattern: /^\/admin\/genres\/[^/]+\/edit\/?$/,
    title: 'Chỉnh sửa thể loại',
    group: 'Quản lý nội dung',
  },
  { pattern: /^\/admin\/branches\/?$/, title: 'Cụm rạp', group: 'Quản lý rạp' },
  { pattern: /^\/admin\/branches\/create\/?$/, title: 'Thêm cụm rạp', group: 'Quản lý rạp' },
  {
    pattern: /^\/admin\/branches\/[^/]+\/edit\/?$/,
    title: 'Chỉnh sửa cụm rạp',
    group: 'Quản lý rạp',
  },
  { pattern: /^\/admin\/branches\/[^/]+\/?$/, title: 'Chi tiết cụm rạp', group: 'Quản lý rạp' },
  { pattern: /^\/admin\/rooms\/?$/, title: 'Phòng chiếu', group: 'Quản lý rạp' },
  { pattern: /^\/admin\/rooms\/create\/?$/, title: 'Thêm phòng chiếu', group: 'Quản lý rạp' },
  {
    pattern: /^\/admin\/rooms\/[^/]+\/edit\/?$/,
    title: 'Chỉnh sửa phòng chiếu',
    group: 'Quản lý rạp',
  },
  { pattern: /^\/admin\/rooms\/[^/]+\/?$/, title: 'Chi tiết phòng chiếu', group: 'Quản lý rạp' },
  { pattern: /^\/admin\/seat-map\/?$/, title: 'Sơ đồ ghế', group: 'Quản lý rạp' },
  { pattern: /^\/admin\/showtimes\/?$/, title: 'Suất chiếu', group: 'Vận hành' },
  { pattern: /^\/admin\/showtimes\/calendar\/?$/, title: 'Lịch chiếu', group: 'Vận hành' },
  {
    pattern: /^\/admin\/showtimes\/calendar\/[^/]+\/?$/,
    title: 'Lịch chiếu',
    group: 'Vận hành',
  },
  { pattern: /^\/admin\/showtimes\/create\/?$/, title: 'Tạo suất chiếu', group: 'Vận hành' },
  {
    pattern: /^\/admin\/showtimes\/[^/]+\/edit\/?$/,
    title: 'Chỉnh sửa suất chiếu',
    group: 'Vận hành',
  },
  { pattern: /^\/admin\/showtimes\/[^/]+\/?$/, title: 'Chi tiết suất chiếu', group: 'Vận hành' },
  { pattern: /^\/admin\/bookings\/?$/, title: 'Đặt vé', group: 'Vận hành' },
  { pattern: /^\/admin\/bookings\/[^/]+\/?$/, title: 'Chi tiết đặt vé', group: 'Vận hành' },
  { pattern: /^\/admin\/check-in\/?$/, title: 'Soát vé', group: 'Vận hành' },
  { pattern: /^\/admin\/check-in\/tickets\/?$/, title: 'Vé & check-in', group: 'Vận hành' },
  { pattern: /^\/admin\/concessions\/?$/, title: 'Bắp nước & Combo', group: 'Vận hành' },
  {
    pattern: /^\/admin\/concessions\/combos\/?$/,
    title: 'Combo',
    group: 'Vận hành',
  },
  {
    pattern: /^\/admin\/concessions\/combos\/create\/?$/,
    title: 'Thêm combo',
    group: 'Vận hành',
  },
  {
    pattern: /^\/admin\/concessions\/combos\/[^/]+\/edit\/?$/,
    title: 'Chỉnh sửa combo',
    group: 'Vận hành',
  },
  {
    pattern: /^\/admin\/concessions\/create\/?$/,
    title: 'Thêm sản phẩm',
    group: 'Vận hành',
  },
  {
    pattern: /^\/admin\/concessions\/[^/]+\/edit\/?$/,
    title: 'Chỉnh sửa sản phẩm',
    group: 'Vận hành',
  },
  { pattern: /^\/admin\/pricing\/?$/, title: 'Bảng giá vé', group: 'Kinh doanh' },
  { pattern: /^\/admin\/pricing\/create\/?$/, title: 'Thêm bảng giá', group: 'Kinh doanh' },
  {
    pattern: /^\/admin\/pricing\/[^/]+\/edit\/?$/,
    title: 'Chỉnh sửa bảng giá',
    group: 'Kinh doanh',
  },
  { pattern: /^\/admin\/surcharges\/?$/, title: 'Phụ thu', group: 'Kinh doanh' },
  { pattern: /^\/admin\/surcharges\/create\/?$/, title: 'Thêm phụ thu', group: 'Kinh doanh' },
  {
    pattern: /^\/admin\/surcharges\/[^/]+\/edit\/?$/,
    title: 'Chỉnh sửa phụ thu',
    group: 'Kinh doanh',
  },
  {
    pattern: /^\/admin\/reports\/revenue\/?$/,
    title: 'Báo cáo doanh thu',
    group: 'Kinh doanh',
  },
  {
    pattern: /^\/admin\/reports\/summary\/?$/,
    title: 'Báo cáo tổng hợp',
    group: 'Kinh doanh',
  },
  { pattern: /^\/admin\/customers\/?$/, title: 'Khách hàng', group: 'Người dùng' },
  { pattern: /^\/admin\/customers\/create\/?$/, title: 'Thêm khách hàng', group: 'Người dùng' },
  {
    pattern: /^\/admin\/customers\/[^/]+\/edit\/?$/,
    title: 'Chỉnh sửa khách hàng',
    group: 'Người dùng',
  },
  { pattern: /^\/admin\/employees\/?$/, title: 'Nhân viên', group: 'Người dùng' },
  { pattern: /^\/admin\/employees\/create\/?$/, title: 'Thêm nhân viên', group: 'Người dùng' },
  {
    pattern: /^\/admin\/employees\/[^/]+\/edit\/?$/,
    title: 'Chỉnh sửa nhân viên',
    group: 'Người dùng',
  },
  { pattern: /^\/admin\/permissions\/?$/, title: 'Phân quyền', group: 'Người dùng' },
  { pattern: /^\/admin\/audit-logs\/?$/, title: 'Nhật ký hoạt động', group: 'Hệ thống' },
  { pattern: /^\/admin\/settings\/?$/, title: 'Cài đặt', group: 'Hệ thống' },
];

export function getRouteMeta(pathname) {
  const match = routeMeta.find((entry) => entry.pattern.test(pathname));
  return match ?? { title: 'Trang quản trị', group: 'Quản trị' };
}
