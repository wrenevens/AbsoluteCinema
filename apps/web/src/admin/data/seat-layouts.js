export const PLACEABLE_SEAT_TYPES = Object.freeze(['standard', 'vip', 'couple']);

const TOKENS = Object.freeze({
  standard: 'standard',
  vip: 'vip',
  coupleStart: 'couple-start',
  coupleEnd: 'couple-end',
  empty: 'empty',
});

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

export const seatTypeMeta = {
  standard: { label: 'Ghế thường', className: 'bg-white border-neutral-300 text-neutral-600' },
  vip: { label: 'Ghế VIP', className: 'bg-primary-50 border-primary-500 text-primary-700' },
  couple: { label: 'Ghế đôi', className: 'bg-success-bg border-success text-success' },
  empty: { label: 'Ô trống', className: 'border-dashed bg-transparent text-neutral-400' },
};
