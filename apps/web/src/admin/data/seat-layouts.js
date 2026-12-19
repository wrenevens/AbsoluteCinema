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

function setSeatType(cells, row, column, type) {
  clearCouplePartner(cells, row, column);
  if (type === 'couple') {
    clearCouplePartner(cells, row, column + 1);
    cells[row][column] = TOKENS.coupleStart;
    cells[row][column + 1] = TOKENS.coupleEnd;
  } else {
    cells[row][column] = TOKENS[type];
  }
}

/** Nhấn đôi hoặc chọn “Xoá ghế”: trả cell (và nửa còn lại của ghế đôi) về ô trống. */
export function clearSeat(layout, rowIndex, columnIndex) {
  const next = cloneLayout(layout);
  setSeatType(next.cells, rowIndex, columnIndex, 'empty');
  return next;
}

/** Đổi loại ghế tại một cell. Ghế đôi chiếm 2 cell liền nhau theo chiều ngang. */
export function applySeatType(layout, rowIndex, columnIndex, type) {
  if (!PLACEABLE_SEAT_TYPES.includes(type)) return layout;
  if (type === 'couple' && columnIndex >= layout.columns - 1) return layout;
  const next = cloneLayout(layout);
  setSeatType(next.cells, rowIndex, columnIndex, type);
  return next;
}

export function getCouplePairStarts(selection, columns) {
  const cells = [...selection].sort((a, b) => a - b);
  const starts = [];
  for (let index = 0; index < cells.length; index += 2) {
    const cell = cells[index];
    if (cell % columns === columns - 1 || cells[index + 1] !== cell + 1) return null;
    starts.push(cell);
  }
  return starts;
}

/** Mỗi chỉ số trong selection là vị trí ô tính từ đầu lưới, theo thứ tự từng hàng. */
export function applySeatSelection(layout, selection, type) {
  const positions = type === 'couple' ? getCouplePairStarts(selection, layout.columns) : selection;
  if (!positions || (type !== 'empty' && !PLACEABLE_SEAT_TYPES.includes(type))) return layout;
  const next = cloneLayout(layout);
  for (const cell of positions) {
    setSeatType(next.cells, Math.floor(cell / layout.columns), cell % layout.columns, type);
  }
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

export function createSeatLayout(rows, columns, type = TOKENS.standard) {
  return { rows, columns, cells: Array.from({ length: rows }, () => Array(columns).fill(type)) };
}

export function toEditorLayout({ width, height, seats }) {
  const layout = createSeatLayout(height, width, TOKENS.empty);
  for (const { rowNo, colNo, type } of seats) {
    const row = layout.cells[rowNo - 1];
    row[colNo - 1] =
      type === 'couple' ? TOKENS.coupleStart : type === 'regular' ? TOKENS.standard : type;
    if (type === 'couple') row[colNo] = TOKENS.coupleEnd;
  }
  return layout;
}

export function serializeSeats(layout) {
  return layout.cells.flatMap((row, rowIndex) =>
    row.flatMap((cell, colIndex) => {
      if (isEmptyCell(cell) || isCoupleEnd(cell)) return [];
      const type = isCoupleStart(cell) ? 'couple' : cell === TOKENS.standard ? 'regular' : cell;
      return [{ rowNo: rowIndex + 1, colNo: colIndex + 1, type }];
    }),
  );
}
