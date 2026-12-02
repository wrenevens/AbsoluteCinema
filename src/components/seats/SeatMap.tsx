import { demoSeats, formatBookingPrice, seatTypes } from '../../data/seats';
import { SeatLegend } from './SeatLegend';

export function SeatMap({
  selectedIds,
  onToggle,
}: {
  selectedIds: ReadonlySet<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <section className="seat-map" aria-label="Sơ đồ ghế">
      <div className="seat-map__scroll">
        <div className="seat-map__room">
          <p className="seat-map__screen">Màn hình</p>
          <div className="seat-map__grid">
            <span className="seat-map__vip-zone" aria-hidden="true" />
            {demoSeats.map(({ id, row, column, type, booked }) => {
              const selected = selectedIds.has(id);
              const { label, price } = seatTypes[type];
              const description = `${id} · ${label}${type === 'couple' ? ' (2 chỗ)' : ''}`;

              return (
                <button
                  key={id}
                  type="button"
                  className="seat-map__seat"
                  style={{
                    gridRow: row,
                    gridColumn: `${column} / span ${type === 'couple' ? 2 : 1}`,
                  }}
                  data-seat-type={type}
                  data-seat-style={booked ? 'booked' : selected ? 'selected' : type}
                  disabled={booked}
                  aria-label={
                    booked
                      ? `${description} · Đã đặt`
                      : `${description} · ${formatBookingPrice(price)}`
                  }
                  aria-pressed={booked ? undefined : selected}
                  title={
                    booked
                      ? `${description} · Đã đặt`
                      : `${description} · ${formatBookingPrice(price)}`
                  }
                  onClick={() => onToggle(id)}
                >
                  {!booked && <span aria-hidden="true">{id}</span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <SeatLegend />
    </section>
  );
}
