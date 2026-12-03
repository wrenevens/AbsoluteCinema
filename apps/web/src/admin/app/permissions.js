/**
 * Central permission catalogue. Components must check permissions, not roles.
 * Backend must still enforce cinema scope for manager/staff accounts.
 */
export const PERMISSIONS = Object.freeze({
  DASHBOARD_READ: 'dashboard:read',

  MOVIE_READ: 'movie:read',
  MOVIE_CREATE: 'movie:create',
  MOVIE_UPDATE: 'movie:update',
  MOVIE_DELETE: 'movie:delete',

  GENRE_READ: 'genre:read',
  GENRE_CREATE: 'genre:create',
  GENRE_UPDATE: 'genre:update',
  GENRE_DELETE: 'genre:delete',

  BRANCH_READ: 'branch:read',
  BRANCH_CREATE: 'branch:create',
  BRANCH_UPDATE: 'branch:update',
  BRANCH_DELETE: 'branch:delete',

  ROOM_READ: 'room:read',
  ROOM_CREATE: 'room:create',
  ROOM_UPDATE: 'room:update',
  ROOM_DELETE: 'room:delete',

  SEAT_MAP_READ: 'seat-map:read',
  SEAT_MAP_UPDATE: 'seat-map:update',

  SHOWTIME_READ: 'showtime:read',
  SHOWTIME_CREATE: 'showtime:create',
  SHOWTIME_UPDATE: 'showtime:update',
  SHOWTIME_DELETE: 'showtime:delete',

  PRICING_READ: 'pricing:read',
  PRICING_CREATE: 'pricing:create',
  PRICING_UPDATE: 'pricing:update',

  BOOKING_READ: 'booking:read',
  BOOKING_UPDATE: 'booking:update',

  CONCESSION_READ: 'concession:read',
  CONCESSION_CREATE: 'concession:create',
  CONCESSION_UPDATE: 'concession:update',

  CUSTOMER_READ: 'customer:read',
  CUSTOMER_CREATE: 'customer:create',
  CUSTOMER_UPDATE: 'customer:update',

  EMPLOYEE_READ: 'employee:read',
  EMPLOYEE_CREATE: 'employee:create',
  EMPLOYEE_UPDATE: 'employee:update',

  USER_READ: 'user:read',
  USER_CREATE: 'user:create',
  USER_UPDATE: 'user:update',
  USER_DELETE: 'user:delete',

  PERMISSION_READ: 'permission:read',
  PERMISSION_UPDATE: 'permission:update',

  REPORT_READ: 'report:read',
  TICKET_CHECKIN_READ: 'ticket:checkin-read',
  TICKET_CHECKIN: 'ticket:check-in',
  AUDIT_READ: 'audit:read',

  SETTINGS_READ: 'settings:read',
  SETTINGS_UPDATE: 'settings:update',
});

export const ALL_PERMISSIONS = Object.values(PERMISSIONS);

export const ROLE_PERMISSIONS = {
  admin: ALL_PERMISSIONS,
  manager: [
    PERMISSIONS.DASHBOARD_READ,
    PERMISSIONS.MOVIE_READ,
    PERMISSIONS.GENRE_READ,
    PERMISSIONS.BRANCH_READ,
    PERMISSIONS.ROOM_READ,
    PERMISSIONS.ROOM_CREATE,
    PERMISSIONS.ROOM_UPDATE,
    PERMISSIONS.SEAT_MAP_READ,
    PERMISSIONS.SEAT_MAP_UPDATE,
    PERMISSIONS.SHOWTIME_READ,
    PERMISSIONS.SHOWTIME_CREATE,
    PERMISSIONS.SHOWTIME_UPDATE,
    PERMISSIONS.PRICING_READ,
    PERMISSIONS.BOOKING_READ,
    PERMISSIONS.CONCESSION_READ,
    PERMISSIONS.CONCESSION_CREATE,
    PERMISSIONS.CONCESSION_UPDATE,
    PERMISSIONS.CUSTOMER_READ,
    PERMISSIONS.EMPLOYEE_READ,
    PERMISSIONS.REPORT_READ,
    PERMISSIONS.TICKET_CHECKIN_READ,
    PERMISSIONS.TICKET_CHECKIN,
    PERMISSIONS.AUDIT_READ,
  ],
  staff: [
    PERMISSIONS.ROOM_READ,
    PERMISSIONS.SEAT_MAP_READ,
    PERMISSIONS.SHOWTIME_READ,
    PERMISSIONS.BOOKING_READ,
    PERMISSIONS.CONCESSION_READ,
    PERMISSIONS.TICKET_CHECKIN_READ,
    PERMISSIONS.TICKET_CHECKIN,
  ],
};

export const ROLE_LABELS = {
  admin: 'Admin',
  manager: 'Manager',
  staff: 'Staff',
};

export const ROLE_DESCRIPTIONS = {
  admin: 'Toàn hệ thống',
  manager: 'Cụm rạp được phân công',
  staff: 'Ca làm việc được phân công',
};

export const PERMISSION_LABELS = {
  [PERMISSIONS.DASHBOARD_READ]: 'Xem tổng quan',
  [PERMISSIONS.MOVIE_READ]: 'Xem phim',
  [PERMISSIONS.MOVIE_CREATE]: 'Thêm phim',
  [PERMISSIONS.MOVIE_UPDATE]: 'Sửa phim',
  [PERMISSIONS.MOVIE_DELETE]: 'Xóa phim',
  [PERMISSIONS.GENRE_READ]: 'Xem thể loại',
  [PERMISSIONS.GENRE_CREATE]: 'Thêm thể loại',
  [PERMISSIONS.GENRE_UPDATE]: 'Sửa thể loại',
  [PERMISSIONS.GENRE_DELETE]: 'Xóa thể loại',
  [PERMISSIONS.BRANCH_READ]: 'Xem cụm rạp',
  [PERMISSIONS.BRANCH_CREATE]: 'Thêm cụm rạp',
  [PERMISSIONS.BRANCH_UPDATE]: 'Sửa cụm rạp',
  [PERMISSIONS.BRANCH_DELETE]: 'Xóa cụm rạp',
  [PERMISSIONS.ROOM_READ]: 'Xem phòng chiếu',
  [PERMISSIONS.ROOM_CREATE]: 'Thêm phòng chiếu',
  [PERMISSIONS.ROOM_UPDATE]: 'Sửa phòng chiếu',
  [PERMISSIONS.ROOM_DELETE]: 'Xóa phòng chiếu',
  [PERMISSIONS.SEAT_MAP_READ]: 'Xem sơ đồ ghế',
  [PERMISSIONS.SEAT_MAP_UPDATE]: 'Chỉnh sửa sơ đồ ghế',
  [PERMISSIONS.SHOWTIME_READ]: 'Xem suất chiếu',
  [PERMISSIONS.SHOWTIME_CREATE]: 'Tạo suất chiếu',
  [PERMISSIONS.SHOWTIME_UPDATE]: 'Sửa suất chiếu',
  [PERMISSIONS.SHOWTIME_DELETE]: 'Hủy suất chiếu',
  [PERMISSIONS.PRICING_READ]: 'Xem bảng giá',
  [PERMISSIONS.PRICING_CREATE]: 'Tạo bảng giá',
  [PERMISSIONS.PRICING_UPDATE]: 'Sửa bảng giá',
  [PERMISSIONS.BOOKING_READ]: 'Xem đặt vé',
  [PERMISSIONS.BOOKING_UPDATE]: 'Xử lý đặt vé',
  [PERMISSIONS.CONCESSION_READ]: 'Xem bắp nước',
  [PERMISSIONS.CONCESSION_CREATE]: 'Thêm sản phẩm',
  [PERMISSIONS.CONCESSION_UPDATE]: 'Sửa sản phẩm',
  [PERMISSIONS.CUSTOMER_READ]: 'Xem khách hàng',
  [PERMISSIONS.CUSTOMER_CREATE]: 'Thêm khách hàng',
  [PERMISSIONS.CUSTOMER_UPDATE]: 'Sửa khách hàng',
  [PERMISSIONS.EMPLOYEE_READ]: 'Xem nhân viên',
  [PERMISSIONS.EMPLOYEE_CREATE]: 'Thêm nhân viên',
  [PERMISSIONS.EMPLOYEE_UPDATE]: 'Sửa nhân viên',
  [PERMISSIONS.USER_READ]: 'Xem tài khoản',
  [PERMISSIONS.USER_CREATE]: 'Tạo tài khoản',
  [PERMISSIONS.USER_UPDATE]: 'Sửa tài khoản',
  [PERMISSIONS.USER_DELETE]: 'Khóa tài khoản',
  [PERMISSIONS.PERMISSION_READ]: 'Xem phân quyền',
  [PERMISSIONS.PERMISSION_UPDATE]: 'Cập nhật phân quyền',
  [PERMISSIONS.REPORT_READ]: 'Xem báo cáo',
  [PERMISSIONS.TICKET_CHECKIN_READ]: 'Xem danh sách vé',
  [PERMISSIONS.TICKET_CHECKIN]: 'Soát vé',
  [PERMISSIONS.AUDIT_READ]: 'Xem nhật ký',
  [PERMISSIONS.SETTINGS_READ]: 'Xem cài đặt',
  [PERMISSIONS.SETTINGS_UPDATE]: 'Cập nhật cài đặt',
};
