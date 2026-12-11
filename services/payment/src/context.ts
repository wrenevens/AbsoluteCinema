import { AsyncLocalStorage } from 'node:async_hooks';
export const requestContext = new AsyncLocalStorage<{ requestId: string; correlationId: string }>();
export function contextHeaders(): Record<string, string> {
  const context = requestContext.getStore();
  return context
    ? { 'X-Request-ID': context.requestId, 'X-Correlation-ID': context.correlationId }
    : {};
}
