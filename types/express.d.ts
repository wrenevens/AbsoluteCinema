import 'express';
import type { AuthUser } from '../services/core/src/modules/auth/auth.types.js';

declare global {
  namespace Express {
    interface Request {
      /** Set by the request-id middleware before any logger or route runs. */
      id: string;
      /** Set by authenticate() from a verified access token; undefined on public routes. */
      user?: AuthUser;
    }
  }
}

export {};
