import { useEffect, useMemo, useRef, useState } from 'react';
import Konva from 'konva';
import { Group, Layer, Rect, Stage, Text } from 'react-konva';
import { Check, Trash2 } from 'lucide-react';
import { seatTypeMeta } from '@/admin/api/dataset';
import {
  applySeatType,
  clearSeat,
  getCellType,
  isCoupleEnd,
  isCoupleStart,
  isEmptyCell,
  MAX_SEAT_COLUMNS,
  MAX_SEAT_ROWS,
  PLACEABLE_SEAT_TYPES,
} from '@/admin/api/dataset';
import { FormField } from '@/admin/components/forms/form-field';
import { Button } from '@/admin/components/ui/button';
import { Input } from '@/admin/components/ui/input';
import { cn } from '@/admin/lib/utils';

const CELL_SIZE = 36;
const CELL_GAP = 8;
const AISLE_GAP = 18;
const LABEL_WIDTH = 28;
const MAP_PADDING = 12;
const SCREEN_AREA = 78;

export const SEAT_PALETTE = {
  standard: { fill: '#ffffff', stroke: '#cbd5e1', text: '#475569' },
  vip: { fill: '#eff6ff', stroke: '#2563eb', text: '#1d4ed8' },
  couple: { fill: '#f0fdf4', stroke: '#16a34a', text: '#15803d' },
  broken: { fill: '#fef2f2', stroke: '#dc2626', text: '#dc2626' },
  booked: { fill: '#cbd5e1', stroke: '#94a3b8', text: '#475569' },
  empty: { fill: 'transparent', stroke: '#94a3b8', text: '#94a3b8' },
};

const LEGEND_ORDER = ['standard', 'vip', 'couple', 'broken', 'booked', 'empty'];

function rowLabel(rowIndex) {
  return rowIndex < 26
    ? String.fromCharCode(65 + rowIndex)
    : `${String.fromCharCode(65 + (rowIndex % 26))}${Math.floor(rowIndex / 26) + 1}`;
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
      style={{ backgroundColor: palette.fill, borderColor: palette.stroke }}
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

/** Form nhập kích thước, dùng chung cho trang phòng chiếu và trang sơ đồ ghế. */
export function SeatLayoutSizeForm({
  idPrefix = 'seat',
  values,
  onChange,
  onContinue,
  errors = {},
  continueLabel = 'Tiếp tục',
  className,
}) {
  return (
    <div className={cn('grid gap-4 sm:grid-cols-3', className)} data-testid="seat-layout-size-form">
      <FormField
        label="Chiều dài (số hàng ghế)"
        htmlFor={`${idPrefix}-rows`}
        required
        hint={`Tối đa ${MAX_SEAT_ROWS} hàng`}
        error={errors.rows}
      >
        <Input
          id={`${idPrefix}-rows`}
          type="number"
          min={1}
          max={MAX_SEAT_ROWS}
          value={values.rows}
          onChange={(event) => onChange({ ...values, rows: event.target.value })}
        />
      </FormField>
      <FormField
        label="Chiều rộng (số ghế đơn mỗi hàng)"
        htmlFor={`${idPrefix}-columns`}
        required
        hint={`Tối đa ${MAX_SEAT_COLUMNS} ghế`}
        error={errors.columns}
      >
        <Input
          id={`${idPrefix}-columns`}
          type="number"
          min={1}
          max={MAX_SEAT_COLUMNS}
          value={values.columns}
          onChange={(event) => onChange({ ...values, columns: event.target.value })}
        />
      </FormField>
      <div className="flex items-end">
        <Button
          id={`${idPrefix}-continue`}
          type="button"
          onClick={onContinue}
          className="w-full sm:w-auto"
        >
          {continueLabel}
        </Button>
      </div>
    </div>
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
  delay,
  onClick,
  onDoubleClick,
  onHover,
}) {
  const groupRef = useRef(null);
  const mounted = useRef(false);
  const type = getCellType(token);
  const palette = SEAT_PALETTE[type] ?? SEAT_PALETTE.standard;
  const isEmpty = isEmptyCell(token);
  const isCouple = isCoupleStart(token);
  const label = seatTypeMeta[type]?.label ?? type;

  useEffect(() => {
    const node = groupRef.current;
    if (!node) return undefined;
    node.scaleX(0.6);
    node.scaleY(0.6);
    node.opacity(0.25);
    const entrance = new Konva.Tween({
      node,
      duration: 0.32,
      delay,
      easing: Konva.Easings.BackEaseOut,
      scaleX: 1,
      scaleY: 1,
      opacity: 1,
    });
    entrance.play();
    return () => entrance.destroy();
  }, [delay]);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return undefined;
    }
    const node = groupRef.current;
    if (!node) return undefined;
    const pulse = new Konva.Tween({
      node,
      duration: 0.14,
      easing: Konva.Easings.EaseInOut,
      scaleX: 1.18,
      scaleY: 1.18,
      onFinish: () => {
        const settle = new Konva.Tween({
          node,
          duration: 0.22,
          easing: Konva.Easings.BackEaseOut,
          scaleX: 1,
          scaleY: 1,
        });
        settle.play();
      },
    });
    pulse.play();
    return () => pulse.destroy();
  }, [token]);

  const handleEnter = (event) => {
    const stage = event.target.getStage();
    if (stage) stage.container().style.cursor = canEdit ? 'pointer' : 'default';
    groupRef.current?.to({ scaleX: 1.05, scaleY: 1.05, duration: 0.12 });
    const seatName = `${rowLabel(rowIndex)}${columnIndex + 1}${isCouple ? `–${columnIndex + 2}` : ''}`;
    onHover(`${seatName} · ${label}`);
  };

  const handleLeave = (event) => {
    const stage = event.target.getStage();
    if (stage) stage.container().style.cursor = 'default';
    groupRef.current?.to({ scaleX: 1, scaleY: 1, duration: 0.12 });
    onHover(null);
  };

  return (
    <Group
      ref={groupRef}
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
        fill={isEmpty ? undefined : palette.fill}
        stroke={palette.stroke}
        strokeWidth={1.5}
        dash={isEmpty ? [5, 4] : undefined}
        shadowColor={isEmpty ? undefined : palette.stroke}
        shadowBlur={isEmpty ? 0 : 3}
        shadowOpacity={isEmpty ? 0 : 0.12}
      />
      {/* Lớp hit trong suốt giúp ô trống (không có nền) vẫn nhận click/double click. */}
      <Rect width={width} height={CELL_SIZE} fill="rgba(0,0,0,0.001)" listening />
      <Text
        text={
          isEmpty
            ? '+'
            : type === 'broken'
              ? '×'
              : isCouple
                ? `${columnIndex + 1}–${columnIndex + 2}`
                : String(columnIndex + 1)
        }
        width={width}
        y={CELL_SIZE / 2 - 8}
        align="center"
        fontSize={isCouple ? 10 : 12}
        fontStyle="bold"
        fontFamily="Inter Variable, Inter, sans-serif"
        fill={palette.text}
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
  const menuRef = useRef(null);
  const [availableWidth, setAvailableWidth] = useState(640);
  const [hovered, setHovered] = useState(null);
  const [selected, setSelected] = useState(null);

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
  }, [layout.rows, layout.columns]);

  useEffect(() => {
    if (!selected) return undefined;
    const handlePointerDown = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setSelected(null);
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setSelected(null);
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
    setSelected({
      row: rowIndex,
      column: columnIndex,
      x: seatX(columnIndex) * scale,
      y: seatY(rowIndex) * scale,
    });
  };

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
  };

  const removeSeat = () => {
    if (!selected) return;
    onChange(clearSeat(layout, selected.row, selected.column));
    onNotice?.('Đã xoá ghế, cell trở thành ô trống.', 'success');
    setSelected(null);
  };

  const menuLayout = useMemo(() => {
    if (!selected) return null;
    const menuWidth = 208;
    const menuHeight = 268;
    const stageHeight = naturalHeight * scale;
    const rawLeft = selected.x + CELL_SIZE * scale + 8;
    const left = Math.max(8, Math.min(rawLeft, Math.max(8, availableWidth - menuWidth - 8)));
    const below = selected.y + CELL_SIZE * scale + 8;
    const top = below + menuHeight > stageHeight ? Math.max(8, selected.y - menuHeight - 8) : below;
    return { left, top };
  }, [selected, availableWidth, naturalHeight, scale]);

  const selectedToken = selected ? layout.cells[selected.row]?.[selected.column] : undefined;
  const selectedIsEmpty = selectedToken ? isEmptyCell(selectedToken) : false;
  const selectedName = selected
    ? `${rowLabel(selected.row)}${selected.column + 1}${isCoupleStart(selectedToken) ? `–${selected.column + 2}` : ''}`
    : '';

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
        role="application"
        aria-label={`Sơ đồ ghế ${roomName}, ${layout.rows} hàng, ${layout.columns} cột. Click để đổi loại ghế, nhấp đôi để tạo ô trống. Không hỗ trợ kéo hoặc phóng to.`}
        className="w-full overflow-hidden rounded-xl border border-neutral-200 bg-white"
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
              fill="#cbd5e1"
              listening={false}
            />
            <Text
              x={screenX}
              y={30}
              width={screenWidth}
              align="center"
              text="MÀN HÌNH"
              fontSize={11}
              fontStyle="bold"
              fill="#94a3b8"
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
                    fill="#94a3b8"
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
                    fill="#94a3b8"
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
                        delay={(rowIndex * layout.columns + columnIndex) * 0.004}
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
          className="absolute z-30 w-[208px] overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-lg"
          style={{ left: menuLayout.left, top: menuLayout.top }}
        >
          <div className="border-b border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-medium text-neutral-700">
            {selectedName} ·{' '}
            {selectedIsEmpty ? 'Ô trống' : seatTypeMeta[getCellType(selectedToken)]?.label}
          </div>
          <div className="p-1.5">
            {placeableTypes.map((type) => (
              <button
                key={type}
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-neutral-700 transition-colors duration-150 hover:bg-neutral-50"
                onClick={() => selectType(type)}
              >
                <SeatTypeSwatch type={type} />
                <span className="flex-1">{seatTypeMeta[type].label}</span>
                {getCellType(selectedToken) === type && !selectedIsEmpty ? (
                  <Check size={14} aria-hidden="true" />
                ) : null}
              </button>
            ))}
          </div>
          <div className="border-t border-neutral-200 p-1.5">
            <button
              type="button"
              role="menuitem"
              disabled={selectedIsEmpty}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-error transition-colors duration-150 hover:bg-error-bg disabled:pointer-events-none disabled:opacity-40"
              onClick={removeSeat}
            >
              <Trash2 size={14} aria-hidden="true" />
              Xoá ghế
            </button>
          </div>
        </div>
      ) : null}

      <p aria-live="polite" className="mt-2 text-center text-xs text-neutral-500">
        {hovered ? `Đang chọn: ${hovered}` : 'Click vào một ô để đổi loại ghế hoặc tạo ghế mới.'}
      </p>
      <p className="mt-1 text-center text-xs text-neutral-400">
        Nhấp đôi vào ghế để biến thành ô trống. Ô trống có viền đứt nét và không có nền; sơ đồ tự
        vừa màn hình.
      </p>
      {showLegend ? <SeatLegend className="mt-4 border-t border-neutral-200 pt-4" /> : null}
    </div>
  );
}
