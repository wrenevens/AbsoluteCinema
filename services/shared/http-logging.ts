import type { IncomingMessage, ServerResponse } from 'node:http';

/** Log operational metadata only; never serialize headers, bodies or query values. */
export const httpLogging = {
  serializers: {
    req: (req: { id?: unknown; method?: string; url?: string }) => ({
      id: req.id,
      method: req.method,
      url: req.url?.split('?')[0],
    }),
    res: (res: { statusCode?: number }) => ({ statusCode: res.statusCode }),
  },
  customLogLevel: (
    _req: IncomingMessage,
    res: ServerResponse,
    err?: Error,
  ): 'error' | 'warn' | 'info' => {
    if (err || res.statusCode >= 500) return 'error';
    return res.statusCode >= 400 ? 'warn' : 'info';
  },
};
