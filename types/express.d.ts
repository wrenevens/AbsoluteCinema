import 'express';

declare global {
  namespace Express {
    interface Request {
      /** Set by the request-id middleware before any logger or route runs. */
      id: string;
    }
  }
}

export {};
