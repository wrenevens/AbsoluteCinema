import { auditoriumSeatLayout, seatLayoutChannel } from '@/features/booking/venues';

export async function refreshRoomLayout(client, roomId, savedLayout) {
  const { queryKey } = auditoriumSeatLayout(roomId);
  if (savedLayout) {
    await client.cancelQueries({ queryKey, exact: true });
    client.setQueryData(queryKey, savedLayout);
  } else {
    await client.invalidateQueries({ queryKey, exact: true });
  }
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(seatLayoutChannel);
    channel.postMessage(roomId);
    channel.close();
  }
}
