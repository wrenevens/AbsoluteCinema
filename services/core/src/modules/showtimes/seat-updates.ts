import type { Server } from 'node:http';
import { Client, type ClientConfig } from 'pg';
import { WebSocket, WebSocketServer } from 'ws';
import { showtimeIdSchema } from './showtime.schemas.js';

const channel = 'cinema_seat_changes';
const message = JSON.stringify({ type: 'seats.changed' });

export function startSeatUpdates(
  server: Server,
  database: ClientConfig,
  allowedOrigins: string[],
  canSubscribe: (showtimeId: string) => Promise<boolean>,
) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  const subscriptions = new Map<WebSocket, string>();
  const awaitingPong = new Set<WebSocket>();
  let listener: Client | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let ready = false;
  let stopped = false;

  function disconnect(client: Client) {
    if (listener !== client) return;
    listener = undefined;
    ready = false;
    // Clients fall back to polling if PostgreSQL stops delivering updates.
    for (const ws of subscriptions.keys()) ws.terminate();
    void client.end().catch(() => undefined);
    if (!stopped) retry = setTimeout(() => void listen(), 2000);
  }

  async function listen() {
    if (stopped) return;
    const client = new Client({ ...database, connectionTimeoutMillis: 5000 });
    listener = client;
    client.on('error', () => disconnect(client));
    client.on('end', () => disconnect(client));
    client.on('notification', ({ channel: source, payload }) => {
      if (source !== channel) return;
      for (const [ws, showtimeId] of subscriptions) {
        if ((payload === showtimeId || payload === '*') && ws.readyState === WebSocket.OPEN) {
          if (ws.bufferedAmount > 64 * 1024) ws.terminate();
          else ws.send(message);
        }
      }
    });
    try {
      await client.connect();
      await client.query('LISTEN ' + channel);
      if (listener === client) ready = true;
    } catch {
      disconnect(client);
    }
  }

  server.on('upgrade', async (request, socket, head) => {
    const path = request.url?.match(/^\/api\/v1\/showtimes\/([^/]+)\/seats\/live$/);
    const parsed = showtimeIdSchema.safeParse({ showtimeId: path?.[1] });
    // The channel contains only public invalidation events, never booking or session data.
    const reject = (status: string) =>
      socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    const handleSocketError = () => socket.destroy();
    socket.on('error', handleSocketError);
    if (!parsed.success) return reject('404 Not Found');
    if (!request.headers.origin || !allowedOrigins.includes(request.headers.origin))
      return reject('403 Forbidden');
    if (!ready) return reject('503 Service Unavailable');
    const showtimeId = parsed.data.showtimeId.toLowerCase();
    try {
      if (!(await canSubscribe(showtimeId))) return reject('404 Not Found');
      if (!ready || stopped) return reject('503 Service Unavailable');
      if (socket.destroyed) return;
      socket.removeListener('error', handleSocketError);
      wss.handleUpgrade(request, socket, head, (ws) => {
        subscriptions.set(ws, showtimeId);
        ws.on('error', () => ws.terminate());
        ws.on('close', () => {
          subscriptions.delete(ws);
          awaitingPong.delete(ws);
        });
        ws.on('pong', () => awaitingPong.delete(ws));
        ws.on('message', () => ws.close(1008, 'Read-only subscription'));
        ws.send(JSON.stringify({ type: 'seats.ready' }));
      });
    } catch {
      reject('503 Service Unavailable');
    }
  });

  const heartbeat = setInterval(() => {
    for (const ws of subscriptions.keys()) {
      if (awaitingPong.has(ws)) ws.terminate();
      else if (ws.readyState === WebSocket.OPEN) {
        awaitingPong.add(ws);
        ws.ping();
      }
    }
  }, 30_000);
  heartbeat.unref();
  void listen();

  return async function stop() {
    stopped = true;
    ready = false;
    clearTimeout(retry);
    clearInterval(heartbeat);
    for (const ws of subscriptions.keys()) ws.terminate();
    wss.close();
    const client = listener;
    listener = undefined;
    await client?.end().catch(() => undefined);
  };
}
