import { useEffect, useRef, useState } from 'react';
import { Group, Layer, Rect, Stage, Text } from 'react-konva';
import { Check, Trash2 } from 'lucide-react';
import {
  applySeatType,
  clearSeat,
  getCellType,
  isCoupleEnd,
  isCoupleStart,
  isEmptyCell,
  PLACEABLE_SEAT_TYPES,
  seatTypeMeta,
} from '@/admin/data/seat-layouts';
import { cn } from '@/admin/lib/utils';

const CELL_SIZE = 40;
const CELL_GAP = 8;
const AISLE_GAP = 16;
const LABEL_WIDTH = 24;
const MAP_PADDING = 12;
const SCREEN_AREA = 80;

const SEAT_PALETTE = {
  standard: { fill: '--color-primary-100', stroke: '--color-primary-500', text: '--foreground' },
  vip: { fill: '--color-warning-bg', stroke: '--color-warning', text: '--foreground' },
  couple: { fill: '--color-neutral-200', stroke: '--color-neutral-500', text: '--foreground' },
  empty: { fill: '--card', stroke: '--color-neutral-400', text: '--color-neutral-600' },
};

const LEGEND_ORDER = ['standard', 'vip', 'couple', 'empty'];

function rowLabel(rowIndex) {
  let label = '';
  for (let row = rowIndex + 1; row > 0; row = Math.floor((row - 1) / 26)) {
    label = String.fromCharCode(65 + ((row - 1) % 26)) + label;
  }
  return label;
}

export function SeatTypeSwatch({ type, className }) {
  const palette = SEAT_PALETTE[type] ?? SEAT_PALETTE.standard;
  return (
    <span
      aria-hidden="true"
      className={cn(
        'size-3 shrink-0 rounded-full border',
        type === 'empty' && 'border-dashed',
        className,
      )}
      style={{ backgroundColor: `var(${palette.fill})`, borderColor: `var(${palette.stroke})` }}
    />
  );
}

export function SeatLegend({ className }) {
  return (
    <ul
      className={cn('flex flex-wrap items-center justify-center gap-x-5 gap-y-2', className)}
      data-testid="seat-legend"
    >
      {LEGEND_ORDER.map((type) => (
        <li key={type} className="inline-flex items-center gap-2 text-xs text-neutral-500">
          <SeatTypeSwatch type={type} />
          {seatTypeMeta[type]?.label ?? type}
        </li>
      ))}
    </ul>
  );
}

function SeatTile({
  token,
  rowIndex,
  columnIndex,
  x,
  y,
  width,
  canEdit,
  focused,
  colors,
  onClick,
  onDoubleClick,
  onHover,
}) {
  const type = getCellType(token);
  const palette = SEAT_PALETTE[type] ?? SEAT_PALETTE.standard;
  const isEmpty = isEmptyCell(token);
  const isCouple = isCoupleStart(token);
  const label = seatTypeMeta[type]?.label ?? type;

  const handleEnter = (event) => {
    const stage = event.target.getStage();
    if (stage) stage.container().style.cursor = canEdit ? 'pointer' : 'default';
    const seatName = `${rowLabel(rowIndex)}${columnIndex + 1}${isCouple ? `–${columnIndex + 2}` : ''}`;
    onHover(`${seatName} · ${label}`);
  };

  const handleLeave = (event) => {
    const stage = event.target.getStage();
    if (stage) stage.container().style.cursor = 'default';
    onHover(null);
  };

  return (
    <Group
      x={x}
      y={y}
      onClick={(event) => onClick(rowIndex, columnIndex, event)}
      onTap={(event) => onClick(rowIndex, columnIndex, event)}
      onDblClick={() => onDoubleClick(rowIndex, columnIndex)}
      onDblTap={() => onDoubleClick(rowIndex, columnIndex)}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
    >
      <Rect
        width={width}
        height={CELL_SIZE}
        cornerRadius={8}
        fill={isEmpty ? undefined : colors.get(palette.fill)}
        stroke={colors.get(focused ? '--ring' : palette.stroke)}
        strokeWidth={focused ? 3 : 1}
        dash={isEmpty && !focused ? [4, 4] : undefined}
      />
      {/* Lớp hit trong suốt giúp ô trống (không có nền) vẫn nhận click/double click. */}
      <Rect width={width} height={CELL_SIZE} fill="rgba(0,0,0,0.001)" listening />
      <Text
        text={
          isEmpty
            ? '+'
            : isCouple
              ? `${columnIndex + 1}–${columnIndex + 2}`
              : String(columnIndex + 1)
        }
        width={width}
        y={CELL_SIZE / 2 - 8}
        align="center"
        fontSize={12}
        fontStyle="bold"
        fontFamily="Inter Variable, Inter, sans-serif"
        fill={colors.get(palette.text)}
        listening={false}
      />
    </Group>
  );
}

/**
 * Canvas dùng chung để chỉnh sửa sơ đồ ghế.
 * - Click một cell: mở menu đổi loại ghế / xoá ghế.
 * - Double click một ghế: biến cell đó thành ô trống.
 * - Ghế đôi vẽ trên 2 cell liền nhau theo chiều ngang.
 */
export function SeatLayoutEditor({
  layout,
  onChange,
  canEdit = true,
  roomName = 'phòng chiếu',
  showLegend = true,
  placeableTypes = PLACEABLE_SEAT_TYPES,
  onNotice,
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const menuRef = useRef(null);
  const [availableWidth, setAvailableWidth] = useState(640);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [hovered, setHovered] = useState(null);
  const [selected, setSelected] = useState(null);
  const [keyboardCell, setKeyboardCell] = useState({ row: 0, column: 0 });
  const [canvasFocused, setCanvasFocused] = useState(false);
  const [colors] = useState(() => {
    const theme = getComputedStyle(document.documentElement);
    const tokens = [
      ...Object.values(SEAT_PALETTE).flatMap(Object.values),
      '--ring',
      '--color-neutral-300',
    ];
    return new Map(tokens.map((token) => [token, theme.getPropertyValue(token).trim()]));
  });

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      setAvailableWidth(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setSelected(null);
    setKeyboardCell({ row: 0, column: 0 });
  }, [layout.rows, layout.columns]);

  useEffect(() => {
    if (!selected) return undefined;
    menuRef.current?.querySelector('button:not(:disabled)')?.focus();
    const handlePointerDown = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setSelected(null);
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setSelected(null);
        canvasRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [selected]);

  const aisleIndex = Math.ceil(layout.columns / 2);
  const seatOriginX = MAP_PADDING + LABEL_WIDTH + AISLE_GAP / 2;
  const seatX = (columnIndex) =>
    seatOriginX +
    columnIndex * (CELL_SIZE + CELL_GAP) +
    (columnIndex >= aisleIndex ? AISLE_GAP : 0);
  const seatY = (rowIndex) => SCREEN_AREA + rowIndex * (CELL_SIZE + CELL_GAP);
  const lastSeatEnd = seatX(layout.columns - 1) + CELL_SIZE;
  const naturalWidth = lastSeatEnd + AISLE_GAP / 2 + LABEL_WIDTH + MAP_PADDING;
  const naturalHeight = SCREEN_AREA + layout.rows * (CELL_SIZE + CELL_GAP) + MAP_PADDING;
  const scale = Math.min(1, Math.max(0.3, (availableWidth - 2) / naturalWidth));
  const screenX = seatOriginX;
  const screenWidth = Math.max(40, naturalWidth - seatOriginX * 2);

  const handleClick = (rowIndex, columnIndex) => {
    if (!canEdit) return;
    setKeyboardCell({ row: rowIndex, column: columnIndex });
    setSelected({ row: rowIndex, column: columnIndex });
  };

  const revealColumn = (row, column) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const left = seatX(column) * scale;
    const width = isCoupleStart(layout.cells[row]?.[column]) ? CELL_SIZE * 2 + CELL_GAP : CELL_SIZE;
    const right = left + width * scale;
    if (left < canvas.scrollLeft) canvas.scrollLeft = left;
    else if (right > canvas.scrollLeft + canvas.clientWidth) {
      canvas.scrollLeft = Math.ceil(right - canvas.clientWidth);
    }
  };

  function handleCanvasKey(event) {
    const moves = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    const { row, column } = keyboardCell;
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      const nextRow = Math.max(0, Math.min(layout.rows - 1, row + move[0]));
      const requestedColumn = Math.max(0, Math.min(layout.columns - 1, column + move[1]));
      let nextColumn = requestedColumn;
      if (isCoupleEnd(layout.cells[nextRow]?.[requestedColumn])) {
        const skipRight = move[1] === 1 && requestedColumn + 1 < layout.columns;
        nextColumn += skipRight ? 1 : -1;
      }
      setKeyboardCell({ row: nextRow, column: nextColumn });
      revealColumn(nextRow, nextColumn);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      revealColumn(row, column);
      handleClick(row, column);
    }
  }

  const handleDoubleClick = (rowIndex, columnIndex) => {
    if (!canEdit) return;
    setSelected(null);
    // Konva có thể emit click sau dblclick; đóng menu thêm một nhịp để menu không mở lại.
    window.setTimeout(() => setSelected(null), 0);
    onChange(clearSeat(layout, rowIndex, columnIndex));
    onNotice?.(`Đã chuyển ghế ${rowLabel(rowIndex)}${columnIndex + 1} thành ô trống.`, 'info');
  };

  const selectType = (type) => {
    if (!selected) return;
    onChange(applySeatType(layout, selected.row, selected.column, type));
    onNotice?.(`Đã cập nhật ${seatTypeMeta[type].label.toLowerCase()}.`, 'success');
    setSelected(null);
    canvasRef.current?.focus();
  };

  const removeSeat = () => {
    if (!selected) return;
    onChange(clearSeat(layout, selected.row, selected.column));
    onNotice?.('Đã xoá ghế, ô trở thành ô trống.', 'success');
    setSelected(null);
    canvasRef.current?.focus();
  };

  const menuLayout = (() => {
    if (!selected) return null;
    const menuWidth = 208;
    const menuHeight = 268;
    const stageHeight = naturalHeight * scale;
    const x = seatX(selected.column) * scale - scrollLeft;
    const y = seatY(selected.row) * scale;
    const rawLeft = x + CELL_SIZE * scale + 8;
    const left = Math.max(8, Math.min(rawLeft, Math.max(8, availableWidth - menuWidth - 8)));
    const below = y + CELL_SIZE * scale + 8;
    const top = below + menuHeight > stageHeight ? Math.max(8, y - menuHeight - 8) : below;
    return { left, top };
  })();

  const selectedToken = selected ? layout.cells[selected.row]?.[selected.column] : undefined;
  const selectedIsEmpty = selectedToken ? isEmptyCell(selectedToken) : false;
  const selectedName = selected
    ? `${rowLabel(selected.row)}${selected.column + 1}${isCoupleStart(selectedToken) ? `–${selected.column + 2}` : ''}`
    : '';
  const keyboardLabel = canvasFocused
    ? `${rowLabel(keyboardCell.row)}${keyboardCell.column + 1} · ${seatTypeMeta[getCellType(layout.cells[keyboardCell.row]?.[keyboardCell.column])]?.label ?? ''}`
    : null;

  return (
    <div
      ref={containerRef}
      className="relative w-full max-w-[860px]"
      data-testid="seat-layout-editor"
      data-layout-rows={layout.rows}
      data-layout-columns={layout.columns}
      data-scale={scale}
      data-selected={selected ? `${selected.row}-${selected.column}` : ''}
      data-layout={JSON.stringify(layout)}
    >
      <div
        ref={canvasRef}
        role={canEdit ? 'application' : 'img'}
        aria-label={`Sơ đồ ghế ${roomName}, ${layout.rows} hàng, ${layout.columns} cột.${canEdit ? ' Dùng phím mũi tên để di chuyển, nhấn Enter để sửa ghế.' : ''}`}
        tabIndex={canEdit ? 0 : undefined}
        onFocus={(event) => {
          setCanvasFocused(true);
          if (event.currentTarget.matches(':focus-visible')) {
            revealColumn(keyboardCell.row, keyboardCell.column);
          }
        }}
        onBlur={() => setCanvasFocused(false)}
        onScroll={(event) => setScrollLeft(event.currentTarget.scrollLeft)}
        onKeyDown={canEdit ? handleCanvasKey : undefined}
        className="w-full overflow-x-auto rounded-xl border border-neutral-200 bg-white"
      >
        <Stage
          width={naturalWidth * scale}
          height={naturalHeight * scale}
          scaleX={scale}
          scaleY={scale}
        >
          <Layer>
            <Rect
              x={screenX}
              y={18}
              width={screenWidth}
              height={5}
              cornerRadius={3}
              fill={colors.get('--color-neutral-300')}
              listening={false}
            />
            <Text
              x={screenX}
              y={30}
              width={screenWidth}
              align="center"
              text="MÀN HÌNH"
              fontSize={12}
              fontStyle="bold"
              fill={colors.get('--color-neutral-600')}
              listening={false}
            />
            {layout.cells.map((row, rowIndex) => {
              const y = seatY(rowIndex);
              return (
                <Group key={rowLabel(rowIndex)}>
                  <Text
                    x={MAP_PADDING}
                    y={y + 11}
                    width={LABEL_WIDTH}
                    align="center"
                    text={rowLabel(rowIndex)}
                    fontSize={12}
                    fontStyle="bold"
                    fill={colors.get('--color-neutral-600')}
                    listening={false}
                  />
                  <Text
                    x={naturalWidth - MAP_PADDING - LABEL_WIDTH}
                    y={y + 11}
                    width={LABEL_WIDTH}
                    align="center"
                    text={rowLabel(rowIndex)}
                    fontSize={12}
                    fontStyle="bold"
                    fill={colors.get('--color-neutral-600')}
                    listening={false}
                  />
                  {row.map((token, columnIndex) => {
                    if (isCoupleEnd(token)) return null;
                    return (
                      <SeatTile
                        key={`${rowLabel(rowIndex)}${columnIndex + 1}`}
                        token={token}
                        rowIndex={rowIndex}
                        columnIndex={columnIndex}
                        x={seatX(columnIndex)}
                        y={y}
                        width={isCoupleStart(token) ? CELL_SIZE * 2 + CELL_GAP : CELL_SIZE}
                        canEdit={canEdit}
                        focused={
                          canvasFocused &&
                          rowIndex === keyboardCell.row &&
                          columnIndex === keyboardCell.column
                        }
                        colors={colors}
                        onClick={handleClick}
                        onDoubleClick={handleDoubleClick}
                        onHover={setHovered}
                      />
                    );
                  })}
                </Group>
              );
            })}
          </Layer>
        </Stage>
      </div>

      {canEdit && selected && menuLayout ? (
        <div
          ref={menuRef}
          role="menu"
          aria-label={`Tuỳ chọn ghế ${selectedName}`}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
            event.preventDefault();
            const items = [...event.currentTarget.querySelectorAll('button:not(:disabled)')];
            const offset = event.key === 'ArrowDown' ? 1 : -1;
            const index = items.indexOf(document.activeElement);
            items[(index + offset + items.length) % items.length]?.focus();
          }}
          className="absolute z-30 w-[208px] overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-lg"
          style={{ left: menuLayout.left, top: menuLayout.top }}
        >
          <div className="border-b border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-medium text-neutral-700">
            {selectedName} ·{' '}
            {selectedIsEmpty ? 'Ô trống' : seatTypeMeta[getCellType(selectedToken)]?.label}
          </div>
          <div className="p-2">
            {placeableTypes.map((type) => (
              <button
                key={type}
                type="button"
                role="menuitem"
                className="flex min-h-(--control-height) w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-neutral-700 transition-colors hover:bg-neutral-50"
                onClick={() => selectType(type)}
              >
                <SeatTypeSwatch type={type} />
                <span className="flex-1">{seatTypeMeta[type].label}</span>
                {getCellType(selectedToken) === type && !selectedIsEmpty ? (
                  <Check size={16} aria-hidden="true" />
                ) : null}
              </button>
            ))}
          </div>
          <div className="border-t border-neutral-200 p-2">
            <button
              type="button"
              role="menuitem"
              disabled={selectedIsEmpty}
              className="flex min-h-(--control-height) w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-error transition-colors hover:bg-error-bg disabled:opacity-50"
              onClick={removeSeat}
            >
              <Trash2 size={16} aria-hidden="true" />
              Xoá ghế
            </button>
          </div>
        </div>
      ) : null}

      <p aria-live="polite" className="mt-2 text-center text-xs text-neutral-500">
        {keyboardLabel ||
          hovered ||
          (canEdit ? 'Chọn một ô để đổi loại ghế hoặc tạo ghế mới.' : '')}
      </p>
      {canEdit && (
        <p className="mt-1 text-center text-xs text-neutral-600">
          Dùng phím mũi tên để di chuyển và Enter để sửa. Nhấp đúp để chuyển nhanh thành ô trống.
        </p>
      )}
      {showLegend ? <SeatLegend className="mt-4 border-t border-neutral-200 pt-4" /> : null}
    </div>
  );
}
