import { initialBranches } from '@/admin/data/branches';

export { cities } from '@/admin/data/branches';

export const branches = initialBranches.map((branch, index) => ({
  ...branch,
  phone: `028 38${index + 10} ${index + 20} ${index + 30}`,
  email: `contact${index + 1}@abscinema.vn`,
  hours: '08:00 – 23:30',
}));

export const genres = [
  {
    id: 'TL-001',
    name: 'Hành động',
    description: 'Phim hành động, phiêu lưu',
    movieCount: 4,
    status: 'active',
  },
  {
    id: 'TL-002',
    name: 'Khoa học viễn tưởng',
    description: 'Không gian, tương lai, công nghệ',
    movieCount: 3,
    status: 'active',
  },
  {
    id: 'TL-003',
    name: 'Hài hước',
    description: 'Giải trí, hài gia đình',
    movieCount: 2,
    status: 'active',
  },
  {
    id: 'TL-004',
    name: 'Kinh dị',
    description: 'Gy phim và tâm lý',
    movieCount: 1,
    status: 'active',
  },
  {
    id: 'TL-005',
    name: 'Hoạt hình',
    description: 'Phim thiếu nhi và gia đình',
    movieCount: 2,
    status: 'active',
  },
  {
    id: 'TL-006',
    name: 'Tình cảm',
    description: 'Tình yêu, gia đình',
    movieCount: 2,
    status: 'paused',
  },
];

export const movies = [
  {
    id: 'MV-001',
    title: 'Đại chiến vì sao',
    duration: 128,
    director: 'Nguyễn Văn Đức',
    cast: 'Hùng Lâm, Minh Anh, Quốc Huy',
    genres: ['Hành động', 'Khoa học viễn tưởng'],
    releaseDate: '2026-11-20',
    language: 'Tiếng Anh',
    rating: 'T16',
    status: 'showing',
    revenue: 1284500000,
    tickets: 8420,
    image: '/images/cinema.png',
    description: 'Hành trình xuyên galaxy của một phi hành đoàn trong nhiệm vụ cứu Trái Đất.',
    trailer: 'https://www.youtube.com/results?search_query=interstellar+trailer',
  },
  {
    id: 'MV-002',
    title: 'Bình minh thứ ba',
    duration: 112,
    director: 'Trần Thuỳ Linh',
    cast: 'Ánh Ngọc, Đức Thịnh, Bảo Châu',
    genres: ['Tình cảm', 'Hài hước'],
    releaseDate: '2026-11-13',
    language: 'Tiếng Việt',
    rating: 'T13',
    status: 'showing',
    revenue: 862000000,
    tickets: 6150,
    image: '/images/cinema.png',
    description: 'Một tuần trời đầy biến cố làm thay đổi cuộc đời ba người bạn cũ.',
    trailer: 'https://www.youtube.com/',
  },
  {
    id: 'MV-003',
    title: 'Bí mật rừng sâu',
    duration: 96,
    director: 'Lê Hoàng Phúc',
    cast: 'Thanh Sơn, Mỹ Linh',
    genres: ['Kinh dị'],
    releaseDate: '2026-11-27',
    language: 'Tiếng Anh',
    rating: 'T18',
    status: 'upcoming',
    revenue: 0,
    tickets: 0,
    image: '/images/cinema.png',
    description: 'Nhóm thám hiểm phát hiện một bí mật bị lãng quên giữa rừng sâu.',
    trailer: 'https://www.youtube.com/',
  },
  {
    id: 'MV-004',
    title: 'Chuyến xe cuối cùng',
    duration: 104,
    director: 'Phạm Quang Minh',
    cast: 'Kim Thư, Long Đẹp, Hà Anh',
    genres: ['Hài hước'],
    releaseDate: '2026-10-30',
    language: 'Tiếng Việt',
    rating: 'T13',
    status: 'showing',
    revenue: 543000000,
    tickets: 4120,
    image: '/images/cinema.png',
    description: 'Chuyến xe cuối đêm trở thành hành trình không thể quên của bốn hành khách.',
    trailer: 'https://www.youtube.com/',
  },
  {
    id: 'MV-005',
    title: 'Thế giới tí hon',
    duration: 88,
    director: 'Vũ Ngọc Hà',
    cast: 'Lồng tiếng: Bảo Ngọc, Minh Triết',
    genres: ['Hoạt hình', 'Hài hước'],
    releaseDate: '2026-11-06',
    language: 'Tiếng Việt',
    rating: 'P',
    status: 'showing',
    revenue: 724000000,
    tickets: 5890,
    image: '/images/cinema.png',
    description: 'Một cậu bé phát hiện ra thế giới thu nhỏ ngay trong sân nhà mình.',
    trailer: 'https://www.youtube.com/',
  },
  {
    id: 'MV-006',
    title: 'Dấu vết thời gian',
    duration: 135,
    director: 'Đặng Minh Khoai',
    cast: 'Việt Anh, Thùy Dương',
    genres: ['Khoa học viễn tưởng', 'Tình cảm'],
    releaseDate: '2026-09-15',
    language: 'Tiếng Anh',
    rating: 'T16',
    status: 'ended',
    revenue: 396000000,
    tickets: 2980,
    image: '/images/cinema.png',
    description: 'Một nhà khoa học tìm lại ký ức qua những mảnh ghép của thời gian.',
    trailer: 'https://www.youtube.com/',
  },
];

export const rooms = [
  {
    id: 'PH-001',
    branchId: 'CN-001',
    branch: 'Rạp Đình Nhất - Cơ sở 1',
    name: 'Phòng 1',
    format: '2D',
    capacity: 96,
    seatMap: '8 × 12',
    status: 'active',
    occupied: 64,
  },
  {
    id: 'PH-002',
    branchId: 'CN-001',
    branch: 'Rạp Đình Nhất - Cơ sở 1',
    name: 'Phòng 2 VIP',
    format: '2D',
    capacity: 64,
    seatMap: '8 × 8',
    status: 'active',
    occupied: 41,
  },
  {
    id: 'PH-003',
    branchId: 'CN-001',
    branch: 'Rạp Đình Nhất - Cơ sở 1',
    name: 'Phòng 3 IMAX',
    format: 'IMAX',
    capacity: 120,
    seatMap: '10 × 12',
    status: 'active',
    occupied: 88,
  },
  {
    id: 'PH-004',
    branchId: 'CN-002',
    branch: 'Rạp Công Ty - Cơ sở 1',
    name: 'Phòng 1',
    format: '3D',
    capacity: 80,
    seatMap: '8 × 10',
    status: 'active',
    occupied: 52,
  },
  {
    id: 'PH-005',
    branchId: 'CN-002',
    branch: 'Rạp Công Ty - Cơ sở 1',
    name: 'Phòng 2',
    format: '2D',
    capacity: 72,
    seatMap: '8 × 9',
    status: 'paused',
    occupied: 0,
  },
  {
    id: 'PH-006',
    branchId: 'CN-003',
    branch: 'Rạp Hòa Bình - Cơ sở 2',
    name: 'Phòng 1',
    format: '2D',
    capacity: 96,
    seatMap: '8 × 12',
    status: 'active',
    occupied: 71,
  },
  {
    id: 'PH-007',
    branchId: 'CN-003',
    branch: 'Rạp Hòa Bình - Cơ sở 2',
    name: 'Phòng Couple',
    format: '2D',
    capacity: 48,
    seatMap: '6 × 8',
    status: 'active',
    occupied: 30,
  },
];

const ROOM_STORAGE_KEY = 'abscinema-rooms';

function readSavedRooms() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ROOM_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Khôi phục phòng đã thêm/sửa trong demo sau khi tải lại trang. */
readSavedRooms().forEach((room) => {
  if (!room?.id) return;
  const index = rooms.findIndex((item) => item.id === room.id);
  if (index >= 0) Object.assign(rooms[index], room);
  else rooms.push(room);
});

/** Lưu phòng trong phiên demo (không có backend thật). */
export function persistRoom(room) {
  if (!room?.id) return;
  const index = rooms.findIndex((item) => item.id === room.id);
  if (index >= 0) Object.assign(rooms[index], room);
  else rooms.push(room);

  if (typeof window === 'undefined') return;
  try {
    const saved = readSavedRooms().filter((item) => item.id !== room.id);
    window.localStorage.setItem(ROOM_STORAGE_KEY, JSON.stringify([...saved, room]));
  } catch {
    // Bỏ qua nếu localStorage không khả dụng.
  }
}

export const seatTypeMeta = {
  standard: { label: 'Ghế thường', className: 'bg-white border-neutral-300 text-neutral-600' },
  vip: { label: 'Ghế VIP', className: 'bg-primary-50 border-primary-500 text-primary-700' },
  couple: { label: 'Ghế đôi', className: 'bg-success-bg border-success text-success' },
  broken: { label: 'Ghế hỏng', className: 'bg-error-bg border-error text-error' },
  booked: { label: 'Đã đặt', className: 'bg-neutral-300 border-neutral-400 text-neutral-600' },
  empty: { label: 'Ô trống', className: 'border-dashed bg-transparent text-neutral-400' },
};

export const showtimes = [
  {
    id: 'ST-001',
    movieId: 'MV-001',
    movie: 'Đại chiến vì sao',
    branchId: 'CN-001',
    branch: 'Rạp Đình Nhất - Cơ sở 1',
    room: 'Phòng 1 IMAX',
    start: '2026-11-27T18:30:00+07:00',
    format: 'IMAX',
    status: 'on-sale',
    sold: 88,
    capacity: 120,
    price: 145000,
  },
  {
    id: 'ST-002',
    movieId: 'MV-002',
    movie: 'Bình minh thứ ba',
    branchId: 'CN-001',
    branch: 'Rạp Đình Nhất - Cơ sở 1',
    room: 'Phòng 2 VIP',
    start: '2026-11-27T20:15:00+07:00',
    format: '2D',
    status: 'on-sale',
    sold: 41,
    capacity: 64,
    price: 115000,
  },
  {
    id: 'ST-003',
    movieId: 'MV-005',
    movie: 'Thế giới tí hon',
    branchId: 'CN-002',
    branch: 'Rạp Công Ty - Cơ sở 1',
    room: 'Phòng 1',
    start: '2026-11-27T19:00:00+07:00',
    format: '3D',
    status: 'started',
    sold: 52,
    capacity: 80,
    price: 95000,
  },
  {
    id: 'ST-004',
    movieId: 'MV-003',
    movie: 'Bí mật rừng sâu',
    branchId: 'CN-003',
    branch: 'Rạp Hòa Bình - Cơ sở 2',
    room: 'Phòng 1',
    start: '2026-11-28T09:30:00+07:00',
    format: '2D',
    status: 'draft',
    sold: 0,
    capacity: 96,
    price: 75000,
  },
  {
    id: 'ST-005',
    movieId: 'MV-001',
    movie: 'Đại chiến vì sao',
    branchId: 'CN-003',
    branch: 'Rạp Hòa Bình - Cơ sở 2',
    room: 'Phòng Couple',
    start: '2026-11-28T13:45:00+07:00',
    format: '2D',
    status: 'paused',
    sold: 18,
    capacity: 48,
    price: 180000,
  },
  {
    id: 'ST-006',
    movieId: 'MV-004',
    movie: 'Chuyến xe cuối cùng',
    branchId: 'CN-002',
    branch: 'Rạp Công Ty - Cơ sở 1',
    room: 'Phòng 2',
    start: '2026-11-28T16:20:00+07:00',
    format: '2D',
    status: 'on-sale',
    sold: 27,
    capacity: 72,
    price: 75000,
  },
  {
    id: 'ST-007',
    movieId: 'MV-006',
    movie: 'Dấu vết thời gian',
    branchId: 'CN-001',
    branch: 'Rạp Đình Nhất - Cơ sở 1',
    room: 'Phòng 3 IMAX',
    start: '2026-11-26T21:00:00+07:00',
    format: 'IMAX',
    status: 'completed',
    sold: 96,
    capacity: 120,
    price: 145000,
  },
];

export const pricingRules = [
  {
    id: 'PR-001',
    name: 'Bảng giá tiêu chuẩn',
    branch: 'Tất cả cụm rạp',
    seatType: 'Standard',
    format: '2D',
    price: 75000,
    status: 'active',
    effectiveFrom: '2026-01-01',
  },
  {
    id: 'PR-002',
    name: 'Bảng giá tiêu chuẩn',
    branch: 'Tất cả cụm rạp',
    seatType: 'Standard',
    format: '3D',
    price: 95000,
    status: 'active',
    effectiveFrom: '2026-01-01',
  },
  {
    id: 'PR-003',
    name: 'Bảng giá tiêu chuẩn',
    branch: 'Tất cả cụm rạp',
    seatType: 'Standard',
    format: 'IMAX',
    price: 120000,
    status: 'active',
    effectiveFrom: '2026-01-01',
  },
  {
    id: 'PR-004',
    name: 'Bảng giá tiêu chuẩn',
    branch: 'Tất cả cụm rạp',
    seatType: 'VIP',
    format: '2D',
    price: 95000,
    status: 'active',
    effectiveFrom: '2026-01-01',
  },
  {
    id: 'PR-005',
    name: 'Bảng giá tiêu chuẩn',
    branch: 'Tất cả cụm rạp',
    seatType: 'VIP',
    format: 'IMAX',
    price: 145000,
    status: 'active',
    effectiveFrom: '2026-01-01',
  },
  {
    id: 'PR-006',
    name: 'Bảng giá tiêu chuẩn',
    branch: 'Tất cả cụm rạp',
    seatType: 'Couple',
    format: '2D',
    price: 180000,
    status: 'active',
    effectiveFrom: '2026-01-01',
  },
  {
    id: 'PR-007',
    name: 'Giá cuối tuần',
    branch: 'Rạp Đình Nhất - Cơ sở 1',
    seatType: 'VIP',
    format: '3D',
    price: 125000,
    status: 'paused',
    effectiveFrom: '2026-11-01',
  },
];

export const surcharges = [
  {
    id: 'PC-001',
    name: 'Phụ thu cuối tuần',
    type: 'Theo ngày',
    value: '20.000 ₫ / vé',
    branch: 'Tất cả cụm rạp',
    status: 'active',
  },
  {
    id: 'PC-002',
    name: 'Phụ thu lễ Tết',
    type: 'Theo khung giờ',
    value: '30.000 ₫ / vé',
    branch: 'Tất cả cụm rạp',
    status: 'active',
  },
  {
    id: 'PC-003',
    name: 'Phụ thu ghế đôi',
    type: 'Theo loại ghế',
    value: '15.000 ₫ / ghế',
    branch: 'Rạp Hòa Bình - Cơ sở 2',
    status: 'paused',
  },
];

export const bookings = [
  {
    id: 'BK-001',
    code: 'ABS8241',
    customer: 'Nguyễn Văn A',
    phone: '0901 234 567',
    movie: 'Đại chiến vì sao',
    showtime: '27/11 · 18:30',
    branch: 'Rạp Đình Nhất - Cơ sở 1',
    seats: 'I6, I7',
    amount: 290000,
    payment: 'paid',
    status: 'confirmed',
    createdAt: '2026-11-27T10:12:00+07:00',
  },
  {
    id: 'BK-002',
    code: 'ABS8242',
    customer: 'Trần Thị B',
    phone: '0912 345 678',
    movie: 'Bình minh thứ ba',
    showtime: '27/11 · 20:15',
    branch: 'Rạp Đình Nhất - Cơ sở 1',
    seats: 'F4, F5',
    amount: 230000,
    payment: 'paid',
    status: 'confirmed',
    createdAt: '2026-11-27T10:34:00+07:00',
  },
  {
    id: 'BK-003',
    code: 'ABS8243',
    customer: 'Lê Văn C',
    phone: '0933 456 789',
    movie: 'Thế giới tí hon',
    showtime: '27/11 · 19:00',
    branch: 'Rạp Công Ty - Cơ sở 1',
    seats: 'D8',
    amount: 95000,
    payment: 'pending',
    status: 'draft',
    createdAt: '2026-11-27T11:02:00+07:00',
  },
  {
    id: 'BK-004',
    code: 'ABS8244',
    customer: 'Phạm Thị D',
    phone: '0944 567 890',
    movie: 'Bí mật rừng sâu',
    showtime: '28/11 · 09:30',
    branch: 'Rạp Hòa Bình - Cơ sở 2',
    seats: 'B2, B3, B4',
    amount: 225000,
    payment: 'paid',
    status: 'confirmed',
    createdAt: '2026-11-27T11:45:00+07:00',
  },
  {
    id: 'BK-005',
    code: 'ABS8245',
    customer: 'Hoàng Văn E',
    phone: '0955 678 901',
    movie: 'Chuyến xe cuối cùng',
    showtime: '28/11 · 16:20',
    branch: 'Rạp Công Ty - Cơ sở 1',
    seats: 'G1',
    amount: 75000,
    payment: 'refunded',
    status: 'cancelled',
    createdAt: '2026-11-26T19:20:00+07:00',
  },
  {
    id: 'BK-006',
    code: 'ABS8246',
    customer: 'Võ Thị F',
    phone: '0966 789 012',
    movie: 'Đại chiến vì sao',
    showtime: '28/11 · 13:45',
    branch: 'Rạp Hòa Bình - Cơ sở 2',
    seats: 'E2, E3',
    amount: 360000,
    payment: 'paid',
    status: 'confirmed',
    createdAt: '2026-11-27T12:08:00+07:00',
  },
];

export const tickets = [
  {
    id: 'TK-001',
    code: 'VE-1001',
    bookingCode: 'ABS8241',
    branchId: 'CN-001',
    customer: 'Nguyễn Văn A',
    movie: 'Đại chiến vì sao',
    showtime: '27/11 · 18:30 · Phòng 3 IMAX',
    seat: 'I6',
    status: 'valid',
  },
  {
    id: 'TK-002',
    code: 'VE-1002',
    bookingCode: 'ABS8241',
    branchId: 'CN-001',
    customer: 'Nguyễn Văn A',
    movie: 'Đại chiến vì sao',
    showtime: '27/11 · 18:30 · Phòng 3 IMAX',
    seat: 'I7',
    status: 'valid',
  },
  {
    id: 'TK-003',
    code: 'VE-1003',
    bookingCode: 'ABS8242',
    branchId: 'CN-001',
    customer: 'Trần Thị B',
    movie: 'Bình minh thứ ba',
    showtime: '27/11 · 20:15 · Phòng 2 VIP',
    seat: 'F4',
    status: 'checked-in',
  },
  {
    id: 'TK-004',
    code: 'VE-1004',
    bookingCode: 'ABS8244',
    branchId: 'CN-003',
    customer: 'Phạm Thị D',
    movie: 'Bí mật rừng sâu',
    showtime: '28/11 · 09:30 · Phòng 1',
    seat: 'B2',
    status: 'valid',
  },
  {
    id: 'TK-005',
    code: 'VE-1005',
    bookingCode: 'ABS8245',
    branchId: 'CN-002',
    customer: 'Hoàng Văn E',
    movie: 'Chuyến xe cuối cùng',
    showtime: '28/11 · 16:20 · Phòng 2',
    seat: 'G1',
    status: 'cancelled',
  },
  {
    id: 'TK-006',
    code: 'VE-1006',
    bookingCode: 'ABS8246',
    branchId: 'CN-003',
    customer: 'Võ Thị F',
    movie: 'Đại chiến vì sao',
    showtime: '28/11 · 13:45 · Phòng Couple',
    seat: 'E2',
    status: 'expired',
  },
];

export const concessions = [
  {
    id: 'CB-001',
    name: 'Bắp rang bơ lớn',
    category: 'Bắp rang',
    price: 45000,
    stock: 120,
    status: 'active',
    image: '/images/cinema.png',
  },
  {
    id: 'CB-002',
    name: 'Pepsi 500ml',
    category: 'Nước uống',
    price: 30000,
    stock: 86,
    status: 'active',
    image: '/images/cinema.png',
  },
  {
    id: 'CB-003',
    name: 'Trà sữa trân châu',
    category: 'Nước uống',
    price: 35000,
    stock: 42,
    status: 'active',
    image: '/images/cinema.png',
  },
  {
    id: 'CB-004',
    name: 'Khoai tây chiên',
    category: 'Đồ ăn nhẹ',
    price: 39000,
    stock: 0,
    status: 'paused',
    image: '/images/cinema.png',
  },
  {
    id: 'CB-005',
    name: 'Chocolate bar',
    category: 'Đồ ngọt',
    price: 25000,
    stock: 64,
    status: 'active',
    image: '/images/cinema.png',
  },
];

export const combos = [
  { id: 'CM-001', name: 'Combo Couple', items: '2 bắp + 2 nước', price: 120000, status: 'active' },
  {
    id: 'CM-002',
    name: 'Combo Family',
    items: '3 bắp + 4 nước + 1 khoai',
    price: 180000,
    status: 'active',
  },
  { id: 'CM-003', name: 'Combo Solo', items: '1 bắp + 1 nước', price: 69000, status: 'active' },
  {
    id: 'CM-004',
    name: 'Combo Đêm khuya',
    items: '1 bắp + 2 trà sữa',
    price: 99000,
    status: 'paused',
  },
];

export const customers = [
  {
    id: 'KH-001',
    name: 'Nguyễn Văn A',
    phone: '0901 234 567',
    email: 'nguyenvana@example.com',
    bookings: 12,
    spent: 1840000,
    status: 'active',
  },
  {
    id: 'KH-002',
    name: 'Trần Thị B',
    phone: '0912 345 678',
    email: 'tranthib@example.com',
    bookings: 8,
    spent: 1120000,
    status: 'active',
  },
  {
    id: 'KH-003',
    name: 'Lê Văn C',
    phone: '0933 456 789',
    email: 'levanc@example.com',
    bookings: 3,
    spent: 285000,
    status: 'active',
  },
  {
    id: 'KH-004',
    name: 'Phạm Thị D',
    phone: '0944 567 890',
    email: 'phamthid@example.com',
    bookings: 5,
    spent: 640000,
    status: 'paused',
  },
  {
    id: 'KH-005',
    name: 'Hoàng Văn E',
    phone: '0955 678 901',
    email: 'hoangvane@example.com',
    bookings: 1,
    spent: 75000,
    status: 'active',
  },
];

export const employees = [
  {
    id: 'NV-001',
    name: 'Vũ Đức Toàn',
    role: 'Quản lý',
    branch: 'Rạp Đình Nhất - Cơ sở 1',
    shift: '08:00 – 16:00',
    phone: '0905 111 222',
    status: 'active',
  },
  {
    id: 'NV-002',
    name: 'Đặng Thuỳ Trang',
    role: 'Nhân viên soát vé',
    branch: 'Rạp Đình Nhất - Cơ sở 1',
    shift: '16:00 – 23:30',
    phone: '0905 333 444',
    status: 'active',
  },
  {
    id: 'NV-003',
    name: 'Bùi Minh Huy',
    role: 'Nhân viên bán vé',
    branch: 'Rạp Công Ty - Cơ sở 1',
    shift: '08:00 – 16:00',
    phone: '0905 555 666',
    status: 'active',
  },
  {
    id: 'NV-004',
    name: 'Ngô Thị Lan',
    role: 'Quản lý',
    branch: 'Rạp Hòa Bình - Cơ sở 2',
    shift: '16:00 – 23:30',
    phone: '0905 777 888',
    status: 'paused',
  },
];

export const auditLogs = [
  {
    id: 'NK-001',
    time: '2026-11-27T12:08:00+07:00',
    actor: 'Trần Quang',
    action: 'Cập nhật giá vé',
    target: 'PR-006 · Couple 2D',
    ip: '10.0.0.12',
    result: 'resolved',
  },
  {
    id: 'NK-002',
    time: '2026-11-27T11:52:00+07:00',
    actor: 'Vũ Đức Toàn',
    action: 'Tạo suất chiếu',
    target: 'ST-006 · Chuyến xe cuối cùng',
    ip: '10.0.1.8',
    result: 'resolved',
  },
  {
    id: 'NK-003',
    time: '2026-11-27T11:30:00+07:00',
    actor: 'Đặng Thuỳ Trang',
    action: 'Soát vé',
    target: 'VE-1003 · F4',
    ip: '10.0.1.21',
    result: 'resolved',
  },
  {
    id: 'NK-004',
    time: '2026-11-27T10:14:00+07:00',
    actor: 'Hệ thống',
    action: 'Thanh toán thất bại',
    target: 'ABS8243',
    ip: '10.0.0.1',
    result: 'failed',
  },
  {
    id: 'NK-005',
    time: '2026-11-26T21:04:00+07:00',
    actor: 'Trần Quang',
    action: 'Cập nhật sơ đồ ghế',
    target: 'PH-003 · Phòng 3 IMAX',
    ip: '10.0.0.12',
    result: 'resolved',
  },
];

export const activities = [
  {
    id: 'HD-001',
    actor: 'Vũ Đức Toàn',
    action: 'tạo suất chiếu mới',
    target: 'Chuyến xe cuối cùng · 28/11 16:20',
    time: '2026-11-27T11:52:00+07:00',
  },
  {
    id: 'HD-002',
    actor: 'Trần Quang',
    action: 'cập nhật bảng giá',
    target: 'Ghế Couple 2D',
    time: '2026-11-27T12:08:00+07:00',
  },
  {
    id: 'HD-003',
    actor: 'Đặng Thuỳ Trang',
    action: 'soát vé thành công',
    target: 'VE-1003 · Trần Thị B',
    time: '2026-11-27T11:30:00+07:00',
  },
  {
    id: 'HD-004',
    actor: 'Hệ thống',
    action: 'ghi nhận đơn đặt vé',
    target: 'ABS8246 · Võ Thị F',
    time: '2026-11-27T12:08:00+07:00',
  },
];

export const calendarDays = [
  { date: '2026-11-27', label: 'Thứ 6', day: '27' },
  { date: '2026-11-28', label: 'Thứ 7', day: '28' },
  { date: '2026-11-29', label: 'CN', day: '29' },
];

export const calendarRooms = ['Phòng 1 IMAX', 'Phòng 2 VIP', 'Phòng 3 2D'];

/** Mỗi cụm rạp dùng cùng tên phòng, nhưng lịch chiếu hoàn toàn độc lập. */
export const calendarRoomsByBranch = Object.fromEntries(
  branches.map((branch) => [branch.id, calendarRooms]),
);

export const calendarEvents = [
  {
    id: 'CE-001',
    branchId: 'CN-001',
    date: '2026-11-27',
    room: 'Phòng 1 IMAX',
    time: '18:30',
    title: 'Đại chiến vì sao',
    status: 'on-sale',
  },
  {
    id: 'CE-002',
    branchId: 'CN-001',
    date: '2026-11-27',
    room: 'Phòng 2 VIP',
    time: '20:15',
    title: 'Bình minh thứ ba',
    status: 'on-sale',
  },
  {
    id: 'CE-003',
    branchId: 'CN-001',
    date: '2026-11-27',
    room: 'Phòng 3 2D',
    time: '16:00',
    title: 'Thế giới tí hon',
    status: 'started',
  },
  {
    id: 'CE-004',
    branchId: 'CN-001',
    date: '2026-11-28',
    room: 'Phòng 1 IMAX',
    time: '09:30',
    title: 'Bí mật rừng sâu',
    status: 'on-sale',
  },
  {
    id: 'CE-005',
    branchId: 'CN-001',
    date: '2026-11-28',
    room: 'Phòng 2 VIP',
    time: '13:45',
    title: 'Đại chiến vì sao',
    status: 'paused',
  },
  {
    id: 'CE-006',
    branchId: 'CN-001',
    date: '2026-11-28',
    room: 'Phòng 3 2D',
    time: '19:20',
    title: 'Chuyến xe cuối cùng',
    status: 'on-sale',
  },
  {
    id: 'CE-007',
    branchId: 'CN-002',
    date: '2026-11-27',
    room: 'Phòng 1 IMAX',
    time: '10:00',
    title: 'Thế giới tí hon',
    status: 'on-sale',
  },
  {
    id: 'CE-008',
    branchId: 'CN-002',
    date: '2026-11-28',
    room: 'Phòng 3 2D',
    time: '15:30',
    title: 'Bình minh thứ ba',
    status: 'completed',
  },
  {
    id: 'CE-009',
    branchId: 'CN-003',
    date: '2026-11-27',
    room: 'Phòng 2 VIP',
    time: '17:45',
    title: 'Đại chiến vì sao',
    status: 'started',
  },
  {
    id: 'CE-010',
    branchId: 'CN-003',
    date: '2026-11-29',
    room: 'Phòng 1 IMAX',
    time: '11:00',
    title: 'Chuyến xe cuối cùng',
    status: 'on-sale',
  },
  {
    id: 'CE-011',
    branchId: 'CN-004',
    date: '2026-11-28',
    room: 'Phòng 3 2D',
    time: '14:00',
    title: 'Bình minh thứ ba',
    status: 'on-sale',
  },
  {
    id: 'CE-012',
    branchId: 'CN-005',
    date: '2026-11-29',
    room: 'Phòng 1 IMAX',
    time: '19:30',
    title: 'Đại chiến vì sao',
    status: 'on-sale',
  },
];

export const systemSettings = {
  cinemaName: 'AbsCinema',
  timezone: 'Asia/Ho_Chi_Minh',
  currency: 'VND',
  language: 'vi-VN',
  openingHour: '08:00',
  closingHour: '23:30',
  onlineBooking: true,
  qrCheckIn: true,
  autoCancelMinutes: 15,
  emailNotifications: true,
  smsNotifications: false,
};

/* -------------------------------------------------------------------------- */
/* Analytics & role scope                                                      */
/* -------------------------------------------------------------------------- */

/** Tài khoản demo được gắn với một cụm rạp duy nhất. */
export const ROLE_BRANCH_IDS = Object.freeze({
  admin: null,
  manager: 'CN-001',
  staff: 'CN-001',
});

export function getBranchIdForRole(role) {
  return ROLE_BRANCH_IDS[role] ?? null;
}

/**
 * Lọc bản ghi theo phạm vi rạp. Bản ghi dùng chung (không có thông tin rạp)
 * và bảng giá áp dụng toàn hệ thống vẫn được giữ lại.
 */
export function scopeRows(rows, branchId) {
  if (!branchId || branchId === 'all') return rows;
  const branch = branches.find((item) => item.id === branchId);
  return rows.filter((row) => {
    if (row.branchId) return row.branchId === branchId || row.branchId === 'all';
    if ('branch' in row) {
      return row.branch === 'Tất cả cụm rạp' || row.branch === branch?.name;
    }
    return true;
  });
}

/** Tìm rạp sở hữu một bản ghi (dùng để chặn truy cập trực tiếp bằng URL). */
export function findBranchId(resource, id) {
  if (resource === 'branch') {
    return branches.some((branch) => branch.id === id) ? id : null;
  }
  const source = {
    room: rooms,
    showtime: showtimes,
    booking: bookings,
  }[resource];
  const record = source?.find((item) => item.id === id);
  if (!record) return null;
  if (record.branchId) return record.branchId;
  return branches.find((branch) => branch.name === record.branch)?.id ?? null;
}

const dateKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function dateKey(date) {
  return dateKeyFormatter.format(date);
}

function shiftDateKey(key, days) {
  const [year, month, day] = key.split('-').map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days, 12));
  return shifted.toISOString().slice(0, 10);
}

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

export const TODAY_KEY = dateKey(new Date());

const analyticsMovieIds = ['MV-001', 'MV-002', 'MV-003', 'MV-004', 'MV-005', 'MV-006'];
const branchWeights = [1, 0.74, 0.68, 0.42, 0.55];
const movieWeights = [1.28, 1.02, 0.45, 0.82, 0.95, 0.7];
const formatPrices = { '2D': 78000, '3D': 98000, IMAX: 138000 };
const formats = ['2D', '3D', 'IMAX'];
// Suất đã hủy không được tính vào bất kỳ KPI nào.
const showtimeStatuses = [
  { value: 'completed', label: 'Đã hoàn thành' },
  { value: 'on-sale', label: 'Đang mở bán' },
  { value: 'started', label: 'Đã bắt đầu' },
];

export const TIME_RANGE_OPTIONS = [
  { value: 'today', label: 'Hôm nay' },
  { value: '7d', label: '7 ngày qua' },
  { value: '30d', label: '30 ngày qua' },
  { value: 'month', label: 'Tháng này' },
  { value: 'year', label: 'Năm nay' },
  { value: 'custom', label: 'Tùy chỉnh' },
];

export const GRANULARITY_OPTIONS = [
  { value: 'auto', label: 'Tự động' },
  { value: 'day', label: 'Theo ngày' },
  { value: 'week', label: 'Theo tuần' },
  { value: 'month', label: 'Theo tháng' },
];

export const FORMAT_OPTIONS = formats;
export const SHOWTIME_STATUS_OPTIONS = showtimeStatuses;

/** Các tiêu chí mà Admin/Manager có thể chọn để so sánh số liệu. */
export const COMPARISON_DIMENSIONS = Object.freeze([
  { value: 'branch', label: 'Cụm rạp', dataKey: 'byBranch' },
  { value: 'movie', label: 'Phim', dataKey: 'byMovie' },
  { value: 'format', label: 'Định dạng', dataKey: 'byFormat' },
  { value: 'status', label: 'Trạng thái', dataKey: 'byStatus' },
]);

/**
 * Dữ liệu suất chiếu tổng hợp cho 365 ngày gần nhất. Mỗi bản ghi đại diện cho
 * một suất chiếu đã phát hành: doanh thu thuần (đã trừ hoàn vé), vé ISSUED,
 * số ghế đã bán / tổng ghế có thể bán và số đơn CONFIRMED.
 */
export const performanceRecords = Array.from({ length: 365 }, (_, dayOffset) => {
  const date = shiftDateKey(TODAY_KEY, -dayOffset);
  return branches.flatMap((branch, branchIndex) =>
    analyticsMovieIds.flatMap((movieId, movieIndex) => {
      if ((dayOffset + branchIndex + movieIndex) % 3 !== 0) return [];
      const random = seededRandom(
        (dayOffset + 1) * 7919 + (branchIndex + 1) * 104729 + (movieIndex + 1) * 15485863,
      );
      const format = formats[(movieIndex + branchIndex) % formats.length];
      const statusRoll = random();
      const status =
        dayOffset === 0 && statusRoll > 0.6
          ? statusRoll > 0.85
            ? 'on-sale'
            : 'started'
          : statusRoll < 0.02
            ? 'cancelled'
            : 'completed';
      const capacity = 60 + Math.floor(random() * 80);
      const fillRate = Math.min(
        0.96,
        (0.52 + random() * 0.42) *
          branchWeights[branchIndex] ** 0.35 *
          movieWeights[movieIndex] ** 0.3,
      );
      const sold = status === 'cancelled' ? 0 : Math.round(capacity * fillRate);
      const issued = Math.max(0, sold - (random() < 0.04 ? 1 : 0));
      const gross = issued * formatPrices[format];
      const refunded =
        status === 'cancelled' || random() > 0.88
          ? Math.round(gross * (0.03 + random() * 0.07))
          : 0;

      return [
        {
          id: `PF-${date}-${branch.id}-${movieId}`,
          date,
          branchId: branch.id,
          branch: branch.name,
          movieId,
          movie: movies.find((item) => item.id === movieId)?.title ?? movieId,
          format,
          status,
          capacity,
          sold,
          issued,
          gross,
          refunded,
          revenue: gross - refunded,
          confirmed: Math.round(issued / 1.8),
        },
      ];
    }),
  );
}).flat();

export function resolveDateRange(range = '30d', custom = {}) {
  const [year, month] = TODAY_KEY.split('-');
  switch (range) {
    case 'today':
      return { from: TODAY_KEY, to: TODAY_KEY };
    case '7d':
      return { from: shiftDateKey(TODAY_KEY, -6), to: TODAY_KEY };
    case 'month':
      return { from: `${year}-${month}-01`, to: TODAY_KEY };
    case 'year':
      return { from: `${year}-01-01`, to: TODAY_KEY };
    case 'custom':
      return {
        from: custom.from || shiftDateKey(TODAY_KEY, -6),
        to: custom.to || TODAY_KEY,
      };
    default:
      return { from: shiftDateKey(TODAY_KEY, -29), to: TODAY_KEY };
  }
}

export function previousDateRange({ from, to }) {
  const [year, month, day] = from.split('-').map(Number);
  const [toYear, toMonth, toDay] = to.split('-').map(Number);
  const length =
    Math.round((Date.UTC(toYear, toMonth - 1, toDay) - Date.UTC(year, month - 1, day)) / 86400000) +
    1;
  const previousTo = shiftDateKey(from, -1);
  return { from: shiftDateKey(previousTo, -(length - 1)), to: previousTo };
}

function sumBy(records, key) {
  return records.reduce((total, record) => total + record[key], 0);
}

function summarize(records) {
  const sold = sumBy(records, 'sold');
  const capacity = sumBy(records, 'capacity');
  return {
    revenue: sumBy(records, 'revenue'),
    gross: sumBy(records, 'gross'),
    refunded: sumBy(records, 'refunded'),
    tickets: sumBy(records, 'issued'),
    sold,
    capacity,
    occupancy: capacity > 0 ? (sold / capacity) * 100 : 0,
    confirmed: sumBy(records, 'confirmed'),
    showtimes: records.length,
  };
}

function groupRecords(records, key, labelFor) {
  const groups = new Map();
  records.forEach((record) => {
    const groupKey = key(record);
    if (!groups.has(groupKey)) groups.set(groupKey, []);
    groups.get(groupKey).push(record);
  });
  return [...groups.entries()]
    .sort(([left], [right]) => String(left).localeCompare(String(right)))
    .map(([groupKey, items]) => ({
      key: groupKey,
      label: labelFor(groupKey),
      ...summarize(items),
    }));
}

function weekKey(date) {
  const monday = shiftDateKey(date, -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7));
  return monday;
}

function formatDayKey(key) {
  const [, month, day] = key.split('-');
  return `${Number(month)}/${Number(day)}`;
}

function formatMonthKey(key) {
  const [year, month] = key.split('-');
  return `${Number(month)}/${String(year).slice(2)}`;
}

/**
 * Truy vấn thống nhất cho mọi KPI và biểu đồ. Tất cả số liệu đều đi qua hàm
 * này để đảm bảo cùng một bộ lọc, cùng một cách tính.
 */
export function queryAnalytics(options = {}) {
  const {
    range = '30d',
    from,
    to,
    branchId = 'all',
    movieId = 'all',
    format = 'all',
    status = 'all',
    granularity = 'auto',
  } = options;
  const bounds = from && to ? { from, to } : resolveDateRange(range, { from, to });
  const records = performanceRecords.filter(
    (record) =>
      record.date >= bounds.from &&
      record.date <= bounds.to &&
      record.status !== 'cancelled' &&
      (branchId === 'all' || record.branchId === branchId) &&
      (movieId === 'all' || record.movieId === movieId) &&
      (format === 'all' || record.format === format) &&
      (status === 'all' || record.status === status),
  );

  const dayCount =
    Math.round(
      (Date.parse(`${bounds.to}T00:00:00Z`) - Date.parse(`${bounds.from}T00:00:00Z`)) / 86400000,
    ) + 1;
  const effectiveGranularity =
    granularity === 'auto'
      ? dayCount <= 31
        ? 'day'
        : dayCount <= 120
          ? 'week'
          : 'month'
      : granularity;

  const timeSeries = groupRecords(
    records,
    (record) =>
      effectiveGranularity === 'day'
        ? record.date
        : effectiveGranularity === 'week'
          ? weekKey(record.date)
          : record.date.slice(0, 7),
    (key) =>
      effectiveGranularity === 'day'
        ? formatDayKey(key)
        : effectiveGranularity === 'week'
          ? `T${formatDayKey(key)}`
          : formatMonthKey(key),
  );

  const byBranch = groupRecords(
    records,
    (record) => record.branchId,
    (key) => branches.find((branch) => branch.id === key)?.name ?? key,
  );
  const byMovie = groupRecords(
    records,
    (record) => record.movieId,
    (key) => movies.find((movie) => movie.id === key)?.title ?? key,
  );
  const byFormat = groupRecords(
    records,
    (record) => record.format,
    (key) => key,
  );
  const byStatus = groupRecords(
    records,
    (record) => record.status,
    (key) => showtimeStatuses.find((status) => status.value === key)?.label ?? key,
  );

  return {
    bounds,
    records,
    totals: summarize(records),
    timeSeries,
    byBranch,
    byMovie,
    byFormat,
    byStatus,
  };
}

/** Dữ liệu tương thích cho các trang báo cáo cũ. */
export const revenueSeries = queryAnalytics({ range: '7d' }).timeSeries.map((item) => ({
  label: item.label,
  revenue: item.revenue,
  tickets: item.tickets,
}));

export const monthlyRevenue = queryAnalytics({ range: 'year', granularity: 'month' })
  .timeSeries.slice(-6)
  .map((item) => ({ label: item.label, revenue: item.revenue }));

export const topMovies = queryAnalytics({ range: '30d' })
  .byMovie.slice(0, 4)
  .map((item) => ({
    id: item.key,
    title: item.label,
    revenue: item.revenue,
    tickets: item.tickets,
  }));
