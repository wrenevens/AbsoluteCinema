import { useEffect, useMemo, useRef, useState } from 'react';
import { Group, Layer, Rect, Stage, Text } from 'react-konva';
import { Check, Trash2 } from 'lucide-react';
import {
  applySeatSelection,
  applySeatType,
  clearSeat,
  getCellType,
  getCouplePairStarts,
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
const DRAG_THRESHOLD = 5;

const SEAT_PALETTE = {
  standard: { fill: '--color-primary-100', stroke: '--color-primary-500', text: '--foreground' },
  vip: { fill: '--color-warning-bg', stroke: '--color-warning', text: '--foreground' },
  couple: { fill: '--color-neutral-200', stroke: '--color-neutral-500', text: '--foreground' },
  empty: { fill: '--card', stroke: '--color-neutral-400', text: '--color-neutral-600' },
};

const LEGEND_ORDER = ['standard', 'vip', 'couple', 'empty'];

function selectionRect(start, end) {
  return {
    left: Math.min(start.x, end.x),
    top: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  };
}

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
  selected,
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
        fill={
          isEmpty
            ? selected
              ? colors.get('--color-primary-100')
              : undefined
            : colors.get(palette.fill)
        }
        stroke={colors.get(selected ? '--color-primary-700' : focused ? '--ring' : palette.stroke)}
        strokeWidth={selected || focused ? 3 : 1}
        dash={focused && selected ? [5, 3] : isEmpty && !focused && !selected ? [4, 4] : undefined}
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
  const stageRef = useRef(null);
  const dragRef = useRef(null);
  const suppressClick = useRef(false);
  const [availableWidth, setAvailableWidth] = useState(640);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [hovered, setHovered] = useState(null);
  const [menu, setMenu] = useState(null);
  const [marquee, setMarquee] = useState(null);
  const [touchSelect, setTouchSelect] = useState(false);
  const [selectedCells, setSelectedCells] = useState(() => new Set());
  const canPairSelection = useMemo(
    () => selectedCells.size > 0 && getCouplePairStarts(selectedCells, layout.columns) !== null,
    [selectedCells, layout.columns],
  );
  const [keyboardCell, setKeyboardCell] = useState({ row: 0, column: 0 });
  const [canvasFocused, setCanvasFocused] = useState(false);
  const [colors] = useState(() => {
    const theme = getComputedStyle(document.documentElement);
    const tokens = [
      ...Object.values(SEAT_PALETTE).flatMap(Object.values),
      '--ring',
      '--color-neutral-300',
      '--color-primary-700',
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
    setMenu(null);
    setKeyboardCell({ row: 0, column: 0 });
  }, [layout.rows, layout.columns]);

  useEffect(() => {
    setSelectedCells(new Set());
  }, [layout]);

  useEffect(() => {
    if (!menu) return undefined;
    menuRef.current?.querySelector('button:not(:disabled)')?.focus();
    const handlePointerDown = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenu(null);
        setSelectedCells(new Set());
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMenu(null);
        setSelectedCells(new Set());
        canvasRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menu]);

  const aisleIndex = Math.ceil(layout.columns / 2);
  const seatOriginX = MAP_PADDING + LABEL_WIDTH + AISLE_GAP / 2;
  const seatX = (columnIndex) =>
    seatOriginX +
    columnIndex * (CELL_SIZE + CELL_GAP) +
    (columnIndex >= aisleIndex ? AISLE_GAP : 0);
  const seatWidth = (column, token) =>
    isCoupleStart(token) ? seatX(column + 1) - seatX(column) + CELL_SIZE : CELL_SIZE;
  const seatY = (rowIndex) => SCREEN_AREA + rowIndex * (CELL_SIZE + CELL_GAP);
  const lastSeatEnd = seatX(layout.columns - 1) + CELL_SIZE;
  const naturalWidth = lastSeatEnd + AISLE_GAP / 2 + LABEL_WIDTH + MAP_PADDING;
  const naturalHeight = SCREEN_AREA + layout.rows * (CELL_SIZE + CELL_GAP) + MAP_PADDING;
  const scale = Math.min(1, Math.max(0.3, (availableWidth - 2) / naturalWidth));
  const stageWidth = Math.ceil(naturalWidth * scale);
  const canvasWidth = Math.max(0, Math.floor(availableWidth - 2));
  const stageOffset = Math.max(0, (canvasWidth - stageWidth) / 2);
  const screenX = seatOriginX;
  const screenWidth = Math.max(40, naturalWidth - seatOriginX * 2);

  function stagePoint(event) {
    const bounds = stageRef.current.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(bounds.width, event.clientX - bounds.left)),
      y: Math.max(0, Math.min(bounds.height, event.clientY - bounds.top)),
    };
  }

  function startDrag(event) {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick.current = false;
    if (!canEdit || (event.pointerType === 'touch' && !touchSelect)) return;
    // Giữ các sự kiện kéo khi con trỏ ra ngoài sơ đồ và vẫn gửi lượt nhấp cho Konva.
    event.target.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      start: stagePoint(event),
      clientX: event.clientX,
      clientY: event.clientY,
    };
  }

  function moveDrag(event) {
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    if (!drag.active) {
      if (Math.hypot(event.clientX - drag.clientX, event.clientY - drag.clientY) < DRAG_THRESHOLD) {
        return;
      }
      drag.active = true;
      suppressClick.current = true;
      setMenu(null);
      setSelectedCells(new Set());
    }
    setMarquee(selectionRect(drag.start, stagePoint(event)));
  }

  function endDrag(event) {
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (!drag.active) return;

    setMarquee(null);
    setTouchSelect(false);
    const { left, top, width, height } = selectionRect(drag.start, stagePoint(event));
    const right = left + width;
    const bottom = top + height;
    const cells = new Set();
    layout.cells.forEach((row, rowIndex) => {
      const y = seatY(rowIndex) * scale;
      if (y > bottom || y + CELL_SIZE * scale < top) return;
      row.forEach((token, column) => {
        if (isCoupleEnd(token)) return;
        const x = seatX(column) * scale;
        if (x > right || x + seatWidth(column, token) * scale < left) return;
        const index = rowIndex * layout.columns + column;
        cells.add(index);
        if (isCoupleStart(token)) cells.add(index + 1);
      });
    });
    if (!cells.size) return;
    const bounds = containerRef.current.getBoundingClientRect();
    setSelectedCells(cells);
    setMenu({
      bulk: true,
      point: { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
    });
  }

  function cancelDrag(event) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setMarquee(null);
  }

  function openSeatMenu(row, column) {
    const firstColumn = isCoupleEnd(layout.cells[row][column]) ? column - 1 : column;
    setKeyboardCell({ row, column: firstColumn });
    setSelectedCells(new Set());
    setMenu({ row, column: firstColumn });
  }

  function toggleSelectedSeat(row, column) {
    const cells = layout.cells[row];
    const firstColumn = isCoupleEnd(cells[column]) ? column - 1 : column;
    const position = row * layout.columns + firstColumn;
    const isCouple = isCoupleStart(cells[firstColumn]);
    setSelectedCells((current) => {
      const next = new Set(current);
      if (next.has(position)) {
        next.delete(position);
        if (isCouple) next.delete(position + 1);
      } else {
        next.add(position);
        if (isCouple) next.add(position + 1);
      }
      return next;
    });
  }

  function applySelection(type) {
    if (!canEdit || !selectedCells.size) return;
    const next = applySeatSelection(layout, selectedCells, type);
    if (next === layout) return;
    onChange(next);
    onNotice?.(`Đã cập nhật ${selectedCells.size} ô được chọn.`, 'success');
    setMenu(null);
    setSelectedCells(new Set());
    canvasRef.current?.focus();
  }

  const revealColumn = (row, column) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const left = stageOffset + seatX(column) * scale;
    const width = seatWidth(column, layout.cells[row]?.[column]);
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
      if (event.repeat) return;
      revealColumn(row, column);
      if (event.key === ' ') toggleSelectedSeat(row, column);
      else if (selectedCells.size) setMenu({ bulk: true, row, column });
      else openSeatMenu(row, column);
    } else if (event.key === 'Escape') {
      setSelectedCells(new Set());
      setTouchSelect(false);
    }
  }

  const handleDoubleClick = (rowIndex, columnIndex) => {
    if (!canEdit || suppressClick.current || touchSelect) return;
    setMenu(null);
    // Konva có thể emit click sau dblclick.
    window.setTimeout(() => setMenu(null), 0);
    onChange(clearSeat(layout, rowIndex, columnIndex));
    onNotice?.(`Đã chuyển ghế ${rowLabel(rowIndex)}${columnIndex + 1} thành ô trống.`, 'info');
  };

  function updateSeat(type) {
    if (menu.bulk) {
      applySelection(type);
      return;
    }
    if (type === 'empty') {
      onChange(clearSeat(layout, menu.row, menu.column));
      onNotice?.('Đã xoá ghế, ô trở thành ô trống.', 'success');
    } else {
      onChange(applySeatType(layout, menu.row, menu.column, type));
      onNotice?.(`Đã cập nhật ${seatTypeMeta[type].label.toLowerCase()}.`, 'success');
    }
    setMenu(null);
    canvasRef.current?.focus();
  }

  const menuLayout = (() => {
    if (!menu) return null;
    const bounds = containerRef.current.getBoundingClientRect();
    const { x, y } = menu.point ?? {
      x: stageOffset + (seatX(menu.column) + CELL_SIZE) * scale - scrollLeft,
      y: (canvasRef.current?.offsetTop ?? 0) + (seatY(menu.row) + CELL_SIZE) * scale,
    };
    const menuWidth = 208;
    const menuHeight = menu.bulk ? 248 : 300;
    const minLeft = Math.max(8, 8 - bounds.left);
    const maxLeft = Math.min(availableWidth, window.innerWidth - bounds.left) - menuWidth - 8;
    const left = Math.max(minLeft, Math.min(x + 8, maxLeft));
    const minTop = Math.max(8, 8 - bounds.top);
    const maxTop = window.innerHeight - bounds.top - menuHeight - 8;
    const top = Math.max(minTop, Math.min(y + 8, maxTop));
    return { left, top };
  })();

  const selected = menu && !menu.bulk ? menu : null;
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
      className="relative mx-auto w-full min-w-0 max-w-[860px]"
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
        aria-label={`Sơ đồ ghế ${roomName}, ${layout.rows} hàng, ${layout.columns} cột.${canEdit ? ' Dùng phím mũi tên để di chuyển, phím cách để chọn ô và Enter để mở menu.' : ''}`}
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
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={cancelDrag}
        onLostPointerCapture={cancelDrag}
        onContextMenu={(event) => {
          if (menu?.bulk || marquee) event.preventDefault();
        }}
        className={cn(
          'w-full select-none overflow-x-auto rounded-xl border border-neutral-200 bg-white',
          touchSelect && 'touch-none',
        )}
      >
        <div ref={stageRef} className="relative mx-auto" style={{ width: stageWidth }}>
          <Stage width={stageWidth} height={naturalHeight * scale} scaleX={scale} scaleY={scale}>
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
                          width={seatWidth(columnIndex, token)}
                          canEdit={canEdit}
                          selected={selectedCells.has(rowIndex * layout.columns + columnIndex)}
                          focused={
                            canvasFocused &&
                            rowIndex === keyboardCell.row &&
                            columnIndex === keyboardCell.column
                          }
                          colors={colors}
                          onClick={(row, column) => {
                            if (canEdit && !suppressClick.current && !touchSelect)
                              openSeatMenu(row, column);
                          }}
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
          {marquee && (
            <div
              data-testid="seat-selection-marquee"
              aria-hidden="true"
              className="pointer-events-none absolute border border-primary-600 bg-primary-500/20"
              style={marquee}
            />
          )}
        </div>
      </div>

      {canEdit && menu && menuLayout ? (
        <div
          ref={menuRef}
          role="menu"
          aria-label={
            menu.bulk ? `Tuỳ chọn cho ${selectedCells.size} ô` : `Tuỳ chọn ghế ${selectedName}`
          }
          onKeyDown={(event) => {
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
            event.preventDefault();
            const items = [...event.currentTarget.querySelectorAll('button:not(:disabled)')];
            const offset = event.key === 'ArrowDown' ? 1 : -1;
            const index = items.indexOf(document.activeElement);
            items[(index + offset + items.length) % items.length]?.focus();
          }}
          className="absolute z-30 max-h-[calc(100dvh-16px)] w-[208px] overflow-y-auto rounded-xl border border-neutral-200 bg-white shadow-lg"
          style={{ left: menuLayout.left, top: menuLayout.top }}
        >
          <div className="border-b border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-medium text-neutral-700">
            {menu.bulk
              ? `Đã chọn ${selectedCells.size} ô`
              : `${selectedName} · ${seatTypeMeta[getCellType(selectedToken)]?.label}`}
          </div>
          <div className="p-2">
            {placeableTypes.map((type) => (
              <button
                key={type}
                type="button"
                role="menuitem"
                disabled={menu.bulk && type === 'couple' && !canPairSelection}
                title={
                  menu.bulk && type === 'couple' && !canPairSelection
                    ? 'Chọn các cặp ô liền nhau trong cùng hàng.'
                    : undefined
                }
                className="flex min-h-(--control-height) w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-neutral-700 transition-colors hover:bg-neutral-50 disabled:opacity-50"
                onClick={() => updateSeat(type)}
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
              onClick={() => updateSeat('empty')}
            >
              <Trash2 size={16} aria-hidden="true" />
              {menu.bulk ? 'Xoá ghế đã chọn' : 'Xoá ghế'}
            </button>
            {!menu.bulk && (
              <button
                type="button"
                role="menuitem"
                className="flex min-h-(--control-height) w-full items-center rounded-lg px-2 py-2 text-left text-sm text-neutral-700 hover:bg-neutral-50"
                onClick={() => {
                  setMenu(null);
                  setTouchSelect(true);
                  canvasRef.current?.focus();
                }}
              >
                Kéo chọn trên màn hình cảm ứng
              </button>
            )}
          </div>
        </div>
      ) : null}

      <p aria-live="polite" className="mt-2 text-center text-xs text-neutral-500">
        {selectedCells.size > 0 && !menu
          ? `Đã chọn ${selectedCells.size} ô. Nhấn Enter để mở menu.`
          : keyboardLabel || hovered}
      </p>
      {canEdit && (
        <p className="mt-1 text-center text-xs text-neutral-600">
          {touchSelect
            ? 'Kéo trên sơ đồ rồi thả để mở menu cho các ô trong vùng chọn.'
            : 'Kéo để chọn một vùng. Dùng phím cách để chọn từng ô và Enter để mở menu.'}
        </p>
      )}
      {showLegend ? <SeatLegend className="mt-4 border-t border-neutral-200 pt-4" /> : null}
    </div>
  );
}
