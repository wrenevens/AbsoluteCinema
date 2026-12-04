import type { CSSProperties } from 'react';
import { seatLabel, seatLabels, type SeatLayout } from '../features/booking/venues';

export function SeatGrid({
  layout,
  selection,
}: {
  layout: SeatLayout;
  selection?: { ids: readonly string[]; onToggle: (id: string) => void };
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
                return (
                  <Seat
                    key={id}
                    className="seat-map__seat"
                    type={selection ? 'button' : undefined}
                    aria-pressed={selection?.ids.includes(id)}
                    onClick={selection ? () => selection.onToggle(id) : undefined}
                    style={{
                      gridRow: rowNo,
                      gridColumn: `${colNo} / span ${type === 'couple' ? 2 : 1}`,
                    }}
                    data-seat-type={type}
                    title={`${position} · ${seatLabels[type]}`}
                  >
                    {position}
                    <span className="cinema-sr-only"> · {seatLabels[type]}</span>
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
    </section>
  );
}
