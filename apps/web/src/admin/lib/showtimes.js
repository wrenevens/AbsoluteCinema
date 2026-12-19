const vietnamDateTime = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function toVietnamDateTime(instant) {
  return vietnamDateTime.format(new Date(instant)).replace(' ', 'T');
}

export function fromVietnamDateTime(value) {
  return new Date(`${value}+07:00`).toISOString();
}

export function formatShowtimeDate(date) {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year.padStart(4, '0')}`;
}

export function formatShowtimeInput(local) {
  const [date, time] = local.split('T');
  return `${formatShowtimeDate(date)} ${time}`;
}

export function parseShowtimeDate(value) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!match) return '';
  const [, day, month, year] = match;
  return `${year}-${month}-${day}`;
}

export function parseShowtimeInput(value) {
  const [date, time, ...extra] = value.trim().split(/\s+/);
  const isoDate = parseShowtimeDate(date);
  return isoDate && time && !extra.length ? `${isoDate}T${time}` : '';
}

export const showtimeStatuses = {
  draft: 'Bản nháp',
  scheduled: 'Đã lên lịch',
  on_sale: 'Đang mở bán',
  started: 'Đang chiếu',
  completed: 'Đã kết thúc',
  cancelled: 'Đã hủy',
};

export const nextShowtimeStatus = {
  draft: 'scheduled',
  scheduled: 'on_sale',
  on_sale: 'started',
  started: 'completed',
};

export function showtimeCollection(cinemaId) {
  return `/cinemas/${encodeURIComponent(cinemaId)}/showtimes`;
}

export function showtimeSaveError(error) {
  if (error.code === 'SHOWTIME_HAS_ACTIVE_BOOKINGS') {
    return 'Suất chiếu còn đơn đang hoạt động. Hãy xử lý các đơn đặt vé trước khi hủy suất chiếu.';
  }
  if (error.code === 'SHOWTIME_OVERLAP') return 'Phòng đã có suất chiếu trùng thời gian này.';
  if (error.code === 'RESOURCE_NOT_FOUND')
    return 'Không tìm thấy suất chiếu, phim hoặc phòng của cụm rạp.';
  if (error.code === 'INVALID_STATUS_TRANSITION') {
    return 'Không thể đổi trạng thái. Kiểm tra giờ chiếu, sơ đồ và bảng giá ghế của phòng.';
  }
  return error.message;
}
