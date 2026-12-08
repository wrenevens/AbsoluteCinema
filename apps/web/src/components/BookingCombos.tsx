import { useId, type ReactNode } from 'react';
import type { BookingCombo, ComboQuantities } from '../features/booking/combos';
import { formatBookingPrice } from '../features/booking/preview';
import { mediaUrl } from '../services/apiClient';

const fallbackImage = `${import.meta.env.BASE_URL}images/demo/seats/combo-1.png`;

export function BookingCombos({
  catalog,
  quantities,
  onChange,
  preview = false,
  children,
}: {
  catalog: readonly BookingCombo[];
  quantities: ComboQuantities;
  onChange: (id: string, difference: number) => void;
  preview?: boolean;
  children?: ReactNode;
}) {
  const headingId = useId();

  return (
    <section className="booking-combos" aria-labelledby={headingId}>
      <h2 id={headingId}>Bắp &amp; nước{preview && ' mẫu'}</h2>
      {children}
      {catalog.length > 0 && (
        <ul className="booking-combos__grid">
          {catalog.map(({ id, name, unitPrice, imageUrl }) => {
            const quantity = quantities[id] ?? 0;
            const source = mediaUrl(imageUrl ?? null);
            // Existing demo catalogs may still use the placeholder host.
            const photo = source && new URL(source).hostname !== 'example.local' ? source : null;
            return (
              <li key={id}>
                <span
                  className="booking-combos__image"
                  style={{ backgroundImage: `url("${fallbackImage}")` }}
                  aria-hidden="true"
                >
                  {photo && (
                    <img
                      key={photo}
                      src={photo}
                      alt=""
                      width="160"
                      height="160"
                      loading="lazy"
                      decoding="async"
                      onError={({ currentTarget }) => {
                        currentTarget.hidden = true;
                      }}
                    />
                  )}
                </span>
                <p className="booking-combos__caption">
                  <strong>{name}</strong>
                  <b>{formatBookingPrice(unitPrice)}</b>
                </p>
                <div className="booking-combos__counter">
                  <button
                    type="button"
                    aria-label={`Giảm ${name}`}
                    disabled={quantity === 0}
                    onClick={() => onChange(id, -1)}
                  >
                    −
                  </button>
                  <span aria-live="polite">{quantity}</span>
                  <button type="button" aria-label={`Thêm ${name}`} onClick={() => onChange(id, 1)}>
                    +
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
