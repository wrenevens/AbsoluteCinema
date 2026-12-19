import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { chatTurns, MAX_HISTORY_BYTES, type ChatTurn } from './chat.schemas.js';

type ChatSession = { id: string; sessionId: string };
const algorithm = 'aes-256-gcm';
const version = 1;
const ivLength = 12;
const tagLength = 16;
const headerLength = 1 + ivLength + tagLength;

function associatedData(session: ChatSession) {
  return Buffer.from(
    JSON.stringify(['absolute-cinema/chat', version, session.id, session.sessionId]),
  );
}

export function sealHistory(key: Buffer, session: ChatSession, turns: ChatTurn[]) {
  const messages = turns.slice(-100);
  let plaintext = JSON.stringify(messages);
  while (Buffer.byteLength(plaintext) > MAX_HISTORY_BYTES) {
    messages.splice(0, 2);
    plaintext = JSON.stringify(messages);
  }

  const iv = randomBytes(ivLength);
  const cipher = createCipheriv(algorithm, key, iv, { authTagLength: tagLength });
  cipher.setAAD(associatedData(session));
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const history = Buffer.concat([Buffer.from([version]), iv, cipher.getAuthTag(), ciphertext]);
  return { history: history.toString('base64url'), messages };
}

export function openHistory(key: Buffer, session: ChatSession, history: string): ChatTurn[] | null {
  const bytes = Buffer.from(history, 'base64url');
  if (
    bytes[0] !== version ||
    bytes.length <= headerLength ||
    bytes.length > headerLength + MAX_HISTORY_BYTES ||
    bytes.toString('base64url') !== history
  )
    return null;

  try {
    const decipher = createDecipheriv(algorithm, key, bytes.subarray(1, 1 + ivLength), {
      authTagLength: tagLength,
    });
    decipher.setAAD(associatedData(session));
    decipher.setAuthTag(bytes.subarray(1 + ivLength, headerLength));
    const plaintext = Buffer.concat([
      decipher.update(bytes.subarray(headerLength)),
      decipher.final(),
    ]);
    const decoded = chatTurns.safeParse(JSON.parse(plaintext.toString('utf8')));
    return decoded.success ? decoded.data : null;
  } catch {
    return null;
  }
}
