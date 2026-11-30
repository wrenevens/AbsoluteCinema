import type { Response } from 'express';

// Shared success envelope: docs/api/conventions.md section 4.1.

export function ok(res: Response, data: unknown, meta: unknown = null, status = 200): void {
  res.status(status).json({ success: true, data, meta });
}

export function created(res: Response, data: unknown, location?: string): void {
  if (location) res.setHeader('Location', location);
  ok(res, data, null, 201);
}

export function noContent(res: Response): void {
  res.status(204).end();
}
