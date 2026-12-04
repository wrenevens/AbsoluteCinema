import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { formatBookingPrice } from '../features/booking/preview';
import { seatPricesQuery } from '../features/booking/pricing';
import { seatLabels, type SeatType } from '../features/booking/venues';
import { CatalogStatus } from './CatalogStatus';

export function SeatPriceList({
  format,
  prices,
}: {
  format: string;
  prices: ReadonlyMap<SeatType, number>;
}) {
  const titleId = useId();
  const query = useQuery(seatPricesQuery);

  return (
    <section className="booking-summary seat-price-list" aria-labelledby={titleId}>
      <h2 id={titleId}>Giá ghế cơ bản · {format}</h2>
      {query.isPending && <CatalogStatus message="Đang tải giá ghế…" />}
      {query.isError && (
        <CatalogStatus message="Không tải được giá ghế." retry={() => void query.refetch()} />
      )}
      {query.isSuccess && (
        <dl className="booking-summary__details">
          {Object.entries(seatLabels).map(([type, label]) => {
            const price = prices.get(type as SeatType);
            return (
              <div key={type}>
                <dt>{label}</dt>
                <dd>{price === undefined ? 'Chưa có giá' : formatBookingPrice(price)}</dd>
              </div>
            );
          })}
        </dl>
      )}
    </section>
  );
}
