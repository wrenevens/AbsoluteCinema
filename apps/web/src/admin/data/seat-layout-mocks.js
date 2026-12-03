/**
 * Mock sơ đồ ghế cho các phòng có sẵn.
 *
 * Mỗi chuỗi trong `patterns` là một hàng ghế. Ký hiệu:
 *   S  ghế thường          V  ghế VIP
 *   C  ghế đôi (chiếm 2 cell ngang, tự sinh nửa còn lại)
 *   X  ghế hỏng            O  ghế đã đặt
 *   -  ô trống (viền đứt nét, không nền)
 *
 * Chuỗi được giãn sang đúng `columns` cell; nếu thiếu thì bù bằng ghế thường.
 */
const TOKEN_BY_CODE = Object.freeze({
  S: 'standard',
  V: 'vip',
  C: 'couple-start',
  X: 'broken',
  O: 'booked',
  '-': 'empty',
});

export const MOCK_SEAT_LAYOUTS = Object.freeze({
  'PH-001': {
    rows: 8,
    columns: 12,
    patterns: [
      'SSSSSSSSSSSS',
      'SOSSSSSOSSSS',
      'SSSSXSSSS-SS',
      'OSSSSSSSSSSO',
      'SSSOSSSSOSSS',
      'VSSSSVSSSSVS',
      'VVOSVVOSVVOS',
      'VVVVVVVVVVVV',
    ],
  },
  'PH-002': {
    rows: 8,
    columns: 8,
    patterns: [
      'SSSSSSSS',
      'SSOOSSSS',
      'SSSSXSSS',
      'OSSSSSSO',
      'VVSSVVSS',
      'VVVV----',
      'VVVVVVVV',
      'VVVVVVVV',
    ],
  },
  'PH-003': {
    rows: 10,
    columns: 12,
    patterns: [
      'CCCCSSSS',
      'CCCOOSSSS',
      'CCSSSSSSSS',
      'SSSSSSSSSSSS',
      'SSSOSSSSOSSS',
      'VSSSSSSSSSSV',
      'VVVSSSSVVVVV',
      'VVVVVVVVVVVV',
      'VVVVVVVVVVVV',
      'VVVVVVVVVVVV',
    ],
  },
  'PH-004': {
    rows: 8,
    columns: 10,
    patterns: [
      'SSSSSSSSSS',
      'SOSSSSSSOS',
      'SSXSSSSSSS',
      'OSSSSSSSSO',
      'VVSSSSSSVV',
      'VVVSSSSVVV',
      'VVVVOOVVVV',
      'VVVVVVVVVV',
    ],
  },
  'PH-005': {
    rows: 8,
    columns: 9,
    patterns: [
      'SSSSSSSSS',
      'SSOSSOSSS',
      'SSSSXSSSS',
      'OSSSSSSSO',
      'VSSSSSSSV',
      'VVSSSVVSS',
      'VVVVVVVVV',
      'VVVVVVVVV',
    ],
  },
  'PH-006': {
    rows: 8,
    columns: 12,
    patterns: [
      'SSSSSSSSSSSS',
      'SSOOSSSSOSSS',
      'CCCCSSSS',
      'CCCOOSSSS',
      'SSSSSSSSSSSS',
      'VSSSSVSSSSVS',
      'VVVSSVVVSSVV',
      'VVVVVVVVVVVV',
    ],
  },
  'PH-007': {
    rows: 6,
    columns: 8,
    patterns: ['CCCC', 'CCCC', 'CCOOSS', 'CCSSSS', 'VVVVOOVV', 'VVVVVVVV'],
  },
});

function expandRow(pattern, columns) {
  const cells = [];
  for (const code of pattern) {
    if (cells.length >= columns) break;
    const token = TOKEN_BY_CODE[code] ?? TOKEN_BY_CODE.S;
    if (token === TOKEN_BY_CODE.C && cells.length + 1 < columns) {
      cells.push(TOKEN_BY_CODE.C, 'couple-end');
    } else {
      cells.push(token === TOKEN_BY_CODE.C ? TOKEN_BY_CODE.S : token);
    }
  }
  while (cells.length < columns) cells.push(TOKEN_BY_CODE.S);
  return cells;
}

/** Trả về layout mock của một phòng, hoặc null nếu phòng đó không có mock. */
export function getMockSeatLayout(roomId) {
  const mock = MOCK_SEAT_LAYOUTS[roomId];
  if (!mock || mock.patterns.length !== mock.rows) return null;
  return {
    rows: mock.rows,
    columns: mock.columns,
    cells: mock.patterns.map((pattern) => expandRow(pattern, mock.columns)),
  };
}
