import { createServer } from 'node:net';
import postgres from 'postgres';

// Local-only PostgreSQL protocol transport. SQL parsing, OID descriptions and
// execution are performed by PGlite; the production postgres.js client performs
// its real parameter serialization, unlike the direct embedded-DB adapter.
export async function postgresWire(db) {
  const sockets = new Set();
  const message = (type, payload) => {
    const length = Buffer.alloc(4);
    length.writeInt32BE(payload.length + 4);
    return Buffer.concat([Buffer.from(type), length, payload]);
  };
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    let pending = Buffer.alloc(0),
      startup = true,
      processing = false;
    async function drain() {
      if (processing) return;
      processing = true;
      try {
        while (pending.length >= (startup ? 4 : 5)) {
          const size = pending.readInt32BE(startup ? 0 : 1) + (startup ? 0 : 1);
          if (pending.length < size) break;
          const frame = pending.subarray(0, size);
          pending = pending.subarray(size);
          if (startup) {
            if (frame.readInt32BE(4) === 80877103) {
              socket.write('N');
              continue;
            }
            startup = false;
            socket.write(
              Buffer.concat([
                message('R', Buffer.alloc(4)),
                message('S', Buffer.from('server_version\0' + '17.0\0')),
                message('S', Buffer.from('client_encoding\0UTF8\0')),
                message('Z', Buffer.from('I')),
              ]),
            );
          } else if (frame[0] === 88) socket.end();
          else socket.write(await db.execProtocolRaw(frame));
        }
      } catch (error) {
        socket.destroy(error);
      } finally {
        processing = false;
      }
    }
    socket.on('error', () => {});
    socket.on('data', (chunk) => {
      pending = Buffer.concat([pending, chunk]);
      void drain();
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const sql = postgres({
    host: '127.0.0.1',
    port: server.address().port,
    user: 'postgres',
    database: 'postgres',
    ssl: false,
    max: 1,
    prepare: false,
    fetch_types: false,
    connect_timeout: 5,
    onnotice: () => {},
  });
  return {
    sql,
    async close() {
      await sql.end({ timeout: 1 });
      for (const socket of sockets) socket.destroy();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
