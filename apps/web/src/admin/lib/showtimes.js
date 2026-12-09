const vietnamClock = new Intl.DateTimeFormat('sv-SE', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
  hourCycle: 'h23',
});

export function toCinemaDateTime(value) {
  return vietnamClock.format(new Date(value)).replace(' ', 'T');
}

export function canEditShowtime(status) {
  return status === 'draft' || status === 'scheduled';
}

export function showtimeSalesLabel({ sold, capacity }) {
  return sold == null || capacity == null ? '—' : `${sold}/${capacity}`;
}

export function showtimeSaveError(error) {
  if (error.code === 'SHOWTIME_OVERLAP') return 'Phòng đã có suất chiếu trùng thời gian này.';
  if (error.code === 'RESOURCE_NOT_FOUND')
    return 'Không tìm thấy suất chiếu, phim hoặc phòng của cụm rạp.';
  if (error.code === 'INVALID_STATUS_TRANSITION') {
    return 'Không thể đổi trạng thái. Kiểm tra giờ chiếu, sơ đồ và bảng giá ghế của phòng.';
  }
  return 'Không lưu được suất chiếu. Vui lòng kiểm tra lại thông tin.';
}
