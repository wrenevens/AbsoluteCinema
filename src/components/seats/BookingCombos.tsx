import { formatBookingPrice } from '../../data/seats';

export const demoComboPrice = 99_000;

export function BookingCombos({
  quantities,
  onChange,
}: {
  quantities: readonly number[];
  onChange: (index: number, difference: number) => void;
}) {
  return (
    <section className="booking-combos" aria-labelledby="booking-combos-title">
      <h2 id="booking-combos-title">Bắp &amp; nước</h2>
      <ul className="booking-combos__grid">
        {quantities.map((quantity, index) => {
          const name = `Combo ${index + 1}`;

          return (
            <li key={name}>
              <img src="/images/demo/seats/combo-1.png" alt="" width="153" height="153" />
              <p className="booking-combos__caption">
                <strong>{name}</strong>
                <span>{formatBookingPrice(demoComboPrice)}</span>
              </p>
              <div className="booking-combos__counter">
                <button
                  type="button"
                  aria-label={`Giảm ${name}`}
                  disabled={quantity === 0}
                  onClick={() => onChange(index, -1)}
                >
                  −
                </button>
                <span>{quantity}</span>
                <button
                  type="button"
                  aria-label={`Thêm ${name}`}
                  onClick={() => onChange(index, 1)}
                >
                  +
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
