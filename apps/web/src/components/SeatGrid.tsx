import type { CSSProperties } from 'react';
import type { SeatStatus } from '../customer/api/showtimes';
import { seatLabel, seatLabels, type SeatLayout } from '../features/booking/venues';

const statuses = {
  available: { label: 'Ghế trống', mark: '' },
  booked: { label: 'Ghế đã được đặt', mark: '×' },
  selected: { label: 'Ghế đang được chọn', mark: '✓' },
  held: { label: 'Ghế đang được giữ', mark: '◷' },
} satisfies Record<SeatStatus, { label: string; mark: string }>;

export function SeatGrid({
  layout,
  selection,
  status,
}: {
  layout: SeatLayout;
  selection?: { ids: readonly string[]; onToggle: (id: string) => void; disabled?: boolean };
  status?: ReadonlyMap<string, SeatStatus>;
}) {
  const { width, height, seats } = layout;
  const Seat = selection ? 'button' : 'span';
  return (
    <section className="seat-map" aria-label="Sơ đồ ghế">
      <div className="seat-map__scroll" tabIndex={0} role="region" aria-label="Hàng ghế">
        <div
          className="seat-map__room"
          style={{ '--seat-columns': width, '--seat-rows': height } as CSSProperties}
        >
          <p className="seat-map__screen">Màn hình</p>
          <p className="seat-map__dimensions">
            {height} hàng × {width} cột
          </p>
          {seats.length ? (
            <div className="seat-map__grid">
              {seats.map(({ id, rowNo, colNo, type }) => {
                const position = seatLabel(rowNo, colNo);
                const selected = selection?.ids.includes(id);
                const state = status?.get(id) ?? (selected ? 'selected' : 'available');
                const { mark, label } = statuses[state];
                const unavailable = state === 'booked' || state === 'held';
                return (
                  <Seat
                    key={id}
                    className="seat-map__seat"
                    type={selection ? 'button' : undefined}
                    aria-pressed={selection ? selected : undefined}
                    disabled={selection ? unavailable || selection.disabled : undefined}
                    onClick={selection ? () => selection.onToggle(id) : undefined}
                    style={{
                      gridRow: rowNo,
                      gridColumn: `${colNo} / span ${type === 'couple' ? 2 : 1}`,
                    }}
                    data-seat-type={type}
                    data-seat-status={state}
                    title={`${position} · ${seatLabels[type]}${status ? ` · ${label}` : ''}`}
                  >
                    <span className="seat-map__label">
                      {position}
                      {status && mark && <span aria-hidden="true"> {mark}</span>}
                    </span>
                    <span className="cinema-sr-only">
                      {' '}
                      · {seatLabels[type]}
                      {status && ` · ${label}`}
                    </span>
                  </Seat>
                );
              })}
            </div>
          ) : (
            <p className="seat-map__dimensions">Phòng chưa cấu hình ghế.</p>
          )}
        </div>
      </div>
      <ul className="seat-legend" aria-label="Loại ghế">
        {Object.entries(seatLabels).map(([type, label]) => (
          <li key={type}>
            <span className="seat-legend__swatch" data-seat-type={type} aria-hidden="true" />
            {label}
          </li>
        ))}
      </ul>
      {status && (
        <ul className="seat-legend" aria-label="Trạng thái ghế">
          {Object.entries(statuses).map(([state, { label, mark }]) => (
            <li key={state}>
              <span className="seat-legend__swatch" data-seat-status={state} aria-hidden="true">
                {mark}
              </span>
              {label}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
