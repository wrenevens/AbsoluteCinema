import { seatTypes } from '../../data/seats';

const legend = [
  ['regular', seatTypes.regular.label],
  ['couple', seatTypes.couple.label],
  ['vip', seatTypes.vip.label],
  ['booked', 'Đã đặt'],
  ['selected', 'Đang chọn'],
] as const;

export function SeatLegend() {
  return (
    <ul className="seat-legend" aria-label="Chú thích sơ đồ ghế">
      {legend.map(([state, label]) => (
        <li key={state}>
          <span className="seat-legend__swatch" data-seat-style={state} aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  );
}
