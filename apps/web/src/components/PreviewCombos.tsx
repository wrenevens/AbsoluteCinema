import { useId } from 'react';
import {
  formatBookingPrice,
  previewCombos,
  type ComboQuantities,
} from '../features/booking/preview';

export function PreviewCombos({
  quantities,
  onChange,
}: {
  quantities: ComboQuantities;
  onChange: (id: keyof ComboQuantities, difference: number) => void;
}) {
  const headingId = useId();

  return (
    <section className="booking-combos" aria-labelledby={headingId}>
      <h2 id={headingId}>Bắp &amp; nước mẫu</h2>
      <ul className="booking-combos__grid">
        {previewCombos.map(({ id, name, unitPrice }) => {
          const quantity = quantities[id] ?? 0;
          return (
            <li key={id}>
              <img src="/images/demo/seats/combo-1.png" alt="" width="153" height="153" />
              <p className="booking-combos__caption">
                <strong>{name}</strong>
                <span>{id}</span>
                <b>{formatBookingPrice(unitPrice)}</b>
              </p>
              <div className="booking-combos__counter">
                <button
                  type="button"
                  aria-label={`Giảm ${name} (${id})`}
                  disabled={quantity === 0}
                  onClick={() => onChange(id, -1)}
                >
                  −
                </button>
                <span aria-live="polite">{quantity}</span>
                <button
                  type="button"
                  aria-label={`Thêm ${name} (${id})`}
                  onClick={() => onChange(id, 1)}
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
