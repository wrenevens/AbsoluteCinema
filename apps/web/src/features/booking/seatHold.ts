import {
  mutationOptions,
  useIsMutating,
  useMutation,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { customerShowtimesApi, type ShowtimeLayout } from '../../customer/api/showtimes';
import { showtimeSeats } from './showtimes';

type SeatHoldAction = { type: 'hold/seatToggled'; seatId: string } | { type: 'hold/cleared' };

export function seatHoldMutation(client: QueryClient, showtimeId: string) {
  const { queryKey } = showtimeSeats(showtimeId);
  return mutationOptions({
    mutationKey: ['showtimes', 'hold', showtimeId],
    async mutationFn(action: SeatHoldAction) {
      await client.cancelQueries({ queryKey, exact: true });
      const layout = client.getQueryData(queryKey);
      if (!layout?.canSelect) return;

      const seatIds = seatHoldUpdate(layout, action);
      if (seatIds) return customerShowtimesApi.setHold(showtimeId, seatIds);
    },
    async onSuccess(fresh) {
      if (!fresh) return;
      await client.cancelQueries({ queryKey, exact: true });
      client.setQueryData(queryKey, fresh);
      // A concurrent WebSocket notification may have started a read during this write.
      // Refetch after publishing the confirmed mutation response to catch later commits.
      return client.invalidateQueries({ queryKey, exact: true });
    },
    onError() {
      return client.invalidateQueries({ queryKey, exact: true });
    },
  });
}

function seatHoldUpdate(layout: ShowtimeLayout, action: SeatHoldAction) {
  const held = layout.seats.filter(({ status }) => status === 'selected').map(({ id }) => id);
  if (action.type === 'hold/cleared') return held.length ? [] : undefined;

  const { seatId } = action;
  const status = layout.seats.find(({ id }) => id === seatId)?.status;
  if (status === 'selected') return held.filter((id) => id !== seatId);
  if (status === 'available') return [...held, seatId];
}

export function useSeatHold(showtimeId: string) {
  const client = useQueryClient();
  const options = seatHoldMutation(client, showtimeId);
  const filter = { mutationKey: options.mutationKey, exact: true };
  const pendingCount = useIsMutating(filter);
  const hold = useMutation(options);

  function dispatch(action: SeatHoldAction) {
    if (client.isMutating(filter) > 0) return false;
    hold.mutate(action);
    return true;
  }

  return { dispatch, pending: pendingCount > 0, error: hold.error };
}
