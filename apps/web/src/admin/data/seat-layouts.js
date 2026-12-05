import { getMockSeatLayout } from './seat-layout-mocks';
import { rooms } from './portal';

const STORAGE_KEY = 'abscinema-seat-layouts';

export const DEFAULT_SEAT_LAYOUT_SIZE = Object.freeze({ rows: 8, columns: 12 });
export const MAX_SEAT_ROWS = 20;
export const MAX_SEAT_COLUMNS = 30;

/**
 * Các loại ghế người dùng có thể tạo từ context menu. `booked` và `empty`
 * chỉ là trạng thái hiển thị nên không nằm trong danh sách này.
 */
export const PLACEABLE_SEAT_TYPES = Object.freeze(['standard', 'vip', 'couple', 'broken']);

const TOKENS = Object.freeze({
  standard: 'standard',
  vip: 'vip',
  coupleStart: 'couple-start',
  coupleEnd: 'couple-end',
  broken: 'broken',
  empty: 'empty',
  booked: 'booked',
});

const VALID_TOKENS = new Set(Object.values(TOKENS));

function clampDimension(value, fallback, maximum) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= maximum ? parsed : fallback;
}

/** Chuyển chuỗi "8 × 12" trong dữ liệu phòng thành { rows, columns }. */
export function parseSeatMap(value) {
  const match = String(value ?? '').match(/^(\d+)\s*[x×]\s*(\d+)$/i);
  if (!match) return { ...DEFAULT_SEAT_LAYOUT_SIZE };
  return {
    rows: clampDimension(match[1], DEFAULT_SEAT_LAYOUT_SIZE.rows, MAX_SEAT_ROWS),
    columns: clampDimension(match[2], DEFAULT_SEAT_LAYOUT_SIZE.columns, MAX_SEAT_COLUMNS),
  };
}

export function formatSeatMap({ rows, columns }) {
  return `${rows} × ${columns}`;
}

/** Kiểm tra 2 ô nhập chiều dài/rộng, trả về null nếu không hợp lệ. */
export function normalizeDimensions(rows, columns) {
  const parsedRows = Number(rows);
  const parsedColumns = Number(columns);
  if (
    !Number.isInteger(parsedRows) ||
    parsedRows < 1 ||
    parsedRows > MAX_SEAT_ROWS ||
    !Number.isInteger(parsedColumns) ||
    parsedColumns < 1 ||
    parsedColumns > MAX_SEAT_COLUMNS
  ) {
    return null;
  }
  return { rows: parsedRows, columns: parsedColumns };
}

/** Tạo sơ đồ mới: mặc định mọi cell đều là ghế đơn. */
export function createSeatLayout(rows, columns) {
  const size = normalizeDimensions(rows, columns) ?? { ...DEFAULT_SEAT_LAYOUT_SIZE };
  return {
    rows: size.rows,
    columns: size.columns,
    cells: Array.from({ length: size.rows }, () => Array(size.columns).fill(TOKENS.standard)),
  };
}

function cloneLayout(layout) {
  return {
    rows: layout.rows,
    columns: layout.columns,
    cells: layout.cells.map((row) => [...row]),
  };
}

function clearCouplePartner(cells, rowIndex, columnIndex) {
  const token = cells[rowIndex][columnIndex];
  if (token === TOKENS.coupleStart && cells[rowIndex][columnIndex + 1] === TOKENS.coupleEnd) {
    cells[rowIndex][columnIndex + 1] = TOKENS.empty;
  }
  if (token === TOKENS.coupleEnd && cells[rowIndex][columnIndex - 1] === TOKENS.coupleStart) {
    cells[rowIndex][columnIndex - 1] = TOKENS.empty;
  }
}

/** Nhấn đôi hoặc chọn “Xoá ghế”: trả cell (và nửa còn lại của ghế đôi) về ô trống. */
export function clearSeat(layout, rowIndex, columnIndex) {
  const next = cloneLayout(layout);
  clearCouplePartner(next.cells, rowIndex, columnIndex);
  next.cells[rowIndex][columnIndex] = TOKENS.empty;
  return next;
}

/** Đổi loại ghế tại một cell. Ghế đôi chiếm 2 cell liền nhau theo chiều ngang. */
export function applySeatType(layout, rowIndex, columnIndex, type) {
  if (!PLACEABLE_SEAT_TYPES.includes(type)) return layout;
  const next = cloneLayout(layout);
  clearCouplePartner(next.cells, rowIndex, columnIndex);

  if (type === 'couple') {
    if (columnIndex >= next.columns - 1) return layout;
    clearCouplePartner(next.cells, rowIndex, columnIndex + 1);
    next.cells[rowIndex][columnIndex] = TOKENS.coupleStart;
    next.cells[rowIndex][columnIndex + 1] = TOKENS.coupleEnd;
    return next;
  }

  next.cells[rowIndex][columnIndex] = TOKENS[type] ?? TOKENS.standard;
  return next;
}

export function getCellType(token) {
  return token === TOKENS.coupleStart || token === TOKENS.coupleEnd ? 'couple' : token;
}

export function isCoupleStart(token) {
  return token === TOKENS.coupleStart;
}

export function isCoupleEnd(token) {
  return token === TOKENS.coupleEnd;
}

export function isEmptyCell(token) {
  return token === TOKENS.empty;
}

/** Số ghế đơn tương đương; ghế đôi được tính là 2 chỗ. */
export function countSeats(layout) {
  return layout.cells.reduce(
    (total, row) => total + row.reduce((sum, token) => sum + (token === TOKENS.empty ? 0 : 1), 0),
    0,
  );
}

function isValidLayout(layout) {
  if (
    !layout ||
    !normalizeDimensions(layout.rows, layout.columns) ||
    !Array.isArray(layout.cells) ||
    layout.cells.length !== layout.rows
  ) {
    return false;
  }
  return layout.cells.every(
    (row) =>
      Array.isArray(row) &&
      row.length === layout.columns &&
      row.every((cell) => VALID_TOKENS.has(cell)),
  );
}

/** Dùng mock riêng cho từng phòng có sẵn; phòng mới tạo thì mặc định toàn ghế đơn. */
function seedLayoutForRoom(roomId) {
  const mock = getMockSeatLayout(roomId);
  if (mock) return mock;

  const room = rooms.find((item) => item.id === roomId);
  const size = parseSeatMap(room?.seatMap);
  return createSeatLayout(size.rows, size.columns);
}

function readStore() {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeStore(store) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Bộ nhớ trình duyệt có thể bị tắt; editor vẫn dùng state trong phiên hiện tại.
  }
}

/** Lấy layout đã lưu của một phòng; nếu chưa có thì khởi tạo từ dữ liệu mẫu. */
export function getRoomLayout(roomId) {
  const stored = readStore()[roomId];
  return isValidLayout(stored) ? stored : seedLayoutForRoom(roomId);
}

export function saveRoomLayout(roomId, layout) {
  if (!roomId || !isValidLayout(layout)) return;
  writeStore({ ...readStore(), [roomId]: layout });
}

export function nextRoomId() {
  const largest = rooms.reduce((max, room) => {
    const number = Number(String(room.id).replace(/\D/g, ''));
    return Number.isFinite(number) ? Math.max(max, number) : max;
  }, 0);
  return `PH-${String(largest + 1).padStart(3, '0')}`;
}
