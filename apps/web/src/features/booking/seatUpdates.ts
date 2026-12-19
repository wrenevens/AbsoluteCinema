import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { coreWebSocketUrl, isResourceNotFound } from '../../services/apiClient';
import { showtimeSeats } from './showtimes';

export function useLiveShowtimeSeats(showtimeId?: string) {
  const client = useQueryClient();
  const [connected, setConnected] = useState(false);
  const query = useQuery({
    ...showtimeSeats(showtimeId),
    refetchInterval: connected ? false : 5_000,
  });
  const subscribe = Boolean(showtimeId && query.data && !isResourceNotFound(query.error));

  useEffect(() => {
    setConnected(false);
    if (!subscribe || !showtimeId) return;
    const queryKey = showtimeSeats(showtimeId).queryKey;
    const url = coreWebSocketUrl(`/showtimes/${encodeURIComponent(showtimeId)}/seats/live`);
    let socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let retryDelay = 1000;
    let disposed = false;

    function refresh() {
      void client.invalidateQueries({ queryKey, exact: true });
    }

    function reconnect() {
      if (disposed) return;
      setConnected(false);
      refresh();
      retry = setTimeout(connect, retryDelay);
      retryDelay = Math.min(retryDelay * 2, 10_000);
    }

    function connect() {
      if (disposed) return;
      try {
        socket = new WebSocket(url);
      } catch {
        reconnect();
        return;
      }
      socket.onmessage = (event) => {
        if (disposed) return;
        if (event.data === '{"type":"seats.ready"}') {
          setConnected(true);
          retryDelay = 1000;
          // Catch changes committed before the server registered the subscription.
          refresh();
        } else if (event.data === '{"type":"seats.changed"}') {
          refresh();
        }
      };
      socket.onclose = reconnect;
      socket.onerror = () => socket?.close();
    }

    // Allow React's initial effect cleanup to cancel a connection before it is opened.
    queueMicrotask(connect);
    return () => {
      disposed = true;
      clearTimeout(retry);
      if (socket) {
        socket.onclose = null;
        socket.onerror = null;
        socket.close();
      }
    };
  }, [client, showtimeId, subscribe]);

  const { data, dataUpdatedAt } = query;
  const nextChangeAt = data?.nextChangeAt;
  const serverTime = data?.serverTime;
  useEffect(() => {
    if (!showtimeId || !nextChangeAt || !serverTime) return;
    // Expiration itself doesn't write to PostgreSQL, so refresh exactly when it is due.
    const remaining =
      dataUpdatedAt + Date.parse(nextChangeAt) - Date.parse(serverTime) - Date.now();
    if (!Number.isFinite(remaining)) return;
    const timer = setTimeout(
      () =>
        void client.invalidateQueries({
          queryKey: showtimeSeats(showtimeId).queryKey,
          exact: true,
        }),
      Math.min(Math.max(remaining + 50, 50), 2_147_483_647),
    );
    return () => clearTimeout(timer);
  }, [client, showtimeId, nextChangeAt, serverTime, dataUpdatedAt]);

  return query;
}
