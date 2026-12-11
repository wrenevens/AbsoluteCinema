import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
export class PaymentError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details: unknown = null) {
    super(message);
    this.name = 'PaymentError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
export function errorCode(error: unknown): string | undefined {
  return error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    ? error.code
    : undefined;
}
export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, _next) => {
  if (res.headersSent) return;
  let status = 500,
    code = 'INTERNAL_ERROR',
    message = 'Unexpected server error.',
    details: unknown = null;
  if (error instanceof PaymentError) {
    ({ status, code, message, details } = error);
  } else if (error instanceof ZodError) {
    status = 422;
    code = 'VALIDATION_ERROR';
    message = 'Invalid request data.';
    details = error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
  } else {
    const dbCode = errorCode(error);
    if (dbCode) {
      if (dbCode === 'PT404') {
        status = 404;
        code = 'RESOURCE_NOT_FOUND';
      } else if (dbCode === 'PT403') {
        status = 403;
        code = 'FORBIDDEN';
      } else if (['PT409', 'PT410', '23505'].includes(dbCode)) {
        status = 409;
        code = dbCode === 'PT410' ? 'CHECKOUT_EXPIRED' : 'IDEMPOTENCY_CONFLICT';
      } else if (['22023', '23514', '22P02', '23502'].includes(dbCode)) {
        status = 422;
        code = 'VALIDATION_ERROR';
      } else {
        status = 503;
        code = 'SERVICE_UNAVAILABLE';
      }
      message = 'Payment operation could not be completed.';
    }
    if (error && typeof error === 'object' && 'type' in error) {
      if (error.type === 'entity.too.large') {
        status = 413;
        code = 'CONTENT_TOO_LARGE';
        message = 'Request body is too large.';
      } else if (error.type === 'entity.parse.failed') {
        status = 400;
        code = 'VALIDATION_ERROR';
        message = 'Malformed JSON request.';
      }
    }
  }
  if (status >= 500) {
    details = null;
    req.log?.error({ code, requestId: res.locals.requestId }, 'Payment operation failed');
  }
  res.status(status).json({
    success: false,
    error: { code, message, details },
    meta: { requestId: res.locals.requestId ?? null },
  });
};
