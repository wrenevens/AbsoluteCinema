import { createHash, randomBytes } from 'node:crypto';

/** 32 random bytes, base64url encoded: refresh tokens and one-time email tokens. */
export function generateOpaqueToken(): string {
  return randomBytes(32).toString('base64url');
}

/** SHA-256 hex digest. Only this digest is stored (char(64) token_hash columns). */
export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}
