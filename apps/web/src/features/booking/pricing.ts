import { queryOptions } from '@tanstack/react-query';
import { listSeatPrices } from '../../customer/api/pricing';

export const seatPricesQuery = queryOptions({
  queryKey: ['booking', 'seat-prices'],
  queryFn: ({ signal }) => listSeatPrices(signal),
});
