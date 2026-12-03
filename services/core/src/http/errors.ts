import type { NextFunction, Request, Response } from 'express';

// Shared error envelope: docs/api/conventions.md section 4.2.
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details: unknown = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface DatabaseError {
  code?: string;
  status?: number;
  constraint?: string;
  message?: string;
  type?: string;
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (res.headersSent) return;

  // PostgreSQL constraint violations are translated here by default;
  // module handlers may throw ApiError for more specific domain codes.
  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Unexpected server error.';
  let details: unknown = null;

  if (err instanceof ApiError) {
    status = err.status;
    code = err.code;
    details = err.details;
    message = err.message;
  } else {
    const error = (err ?? {}) as DatabaseError;
    if (error.code === '23P01') {
      status = 409;
      code = 'SEAT_OVERLAP';
      message = 'Seat overlaps another seat.';
    } else if (error.code === '23514') {
      const resize = error.message?.includes('Resize would leave seats');
      const bounds = error.message?.includes('Seat exceeds auditorium');
      status = resize ? 409 : 422;
      code = resize ? 'LAYOUT_CONFLICT' : bounds ? 'SEAT_OUT_OF_BOUNDS' : 'VALIDATION_ERROR';
      message = 'Database constraint rejected the request.';
    } else if (error.status === 413) {
      status = 413;
      code = 'PAYLOAD_TOO_LARGE';
      message = 'Request body too large.';
    } else if (error.code === '23505') {
      status = 409;
      code = 'DUPLICATE_RESOURCE';
      message = 'Resource already exists.';
    } else if (error.code === '23503') {
      status = 422;
      code = 'VALIDATION_ERROR';
      message = 'Referenced resource does not exist.';
    } else if (error.status === 413 || error.type === 'entity.too.large') {
      status = 413;
      code = 'PAYLOAD_TOO_LARGE';
      message = 'Request body is too large.';
    } else if (error.status === 400 || error.type === 'entity.parse.failed') {
      status = 400;
      code = 'VALIDATION_ERROR';
      message = 'Malformed request body.';
    }
  }

  if (status >= 500 && process.env.NODE_ENV === 'production') {
    // Never expose stack traces, SQL or infrastructure details.
    details = null;
  }

  res.status(status).json({
    success: false,
    error: { code, message, details },
    meta: { requestId: res.locals.requestId ?? null },
  });
}
