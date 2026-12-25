import { Router, type RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Knex } from 'knex';
import { ApiError } from '../../http/errors.js';
import { ok } from '../../http/responses.js';
import { parseOrThrow } from '../../http/validation.js';
import { authorize } from '../../middleware/auth.js';
import type { AuthRepository } from '../auth/auth.repository.js';
import { hasPermission } from '../auth/permissions.js';
import { createChatCatalog, type AuthorizeChat } from './chat-catalog.js';
import { openHistory, sealHistory } from './chat-history.js';
import { answerChat, CHAT_DEADLINE_MS, type ChatProvider } from './chat-provider.js';
import { chatHistoryBody, chatMessageBody } from './chat.schemas.js';

export type ChatConfig = { historyKey: Buffer | null; provider: ChatProvider | null };

export function createChatRouter(
  db: Knex,
  auth: Pick<AuthRepository, 'findAccountById' | 'isSessionActive'>,
  authenticate: RequestHandler,
  config: ChatConfig,
) {
  const router = Router();
  const pending = new Set<string>();
  const authorizeSession: AuthorizeChat = async (user) => {
    if (!user?.sessionId) throw new ApiError(401, 'UNAUTHORIZED', 'An active login is required.');
    const account = await auth.findAccountById(user.id);
    if (
      !account ||
      account.locked ||
      !account.emailVerified ||
      !(await auth.isSessionActive(user.id, user.sessionId))
    ) {
      throw new ApiError(401, 'UNAUTHORIZED', 'An active login is required.');
    }
    if (user.role !== account.role || !hasPermission(account.role, 'chat:use')) {
      throw new ApiError(403, 'FORBIDDEN', 'Chat is unavailable for this account.');
    }
    return { id: user.id, sessionId: user.sessionId };
  };
  const catalog = createChatCatalog(db, authorizeSession);
  const protect = [authenticate, authorize('chat:use')];
  const limitMessages = rateLimit({
    windowMs: 60_000,
    limit: 8,
    keyGenerator: (req) => req.user!.id,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(new ApiError(429, 'RATE_LIMIT_EXCEEDED', 'Too many chat requests.')),
  });

  router.post('/chat/history', ...protect, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const session = await authorizeSession(req.user);
    const { history } = parseOrThrow(chatHistoryBody, req.body, 400);
    if (!config.historyKey) throw new ApiError(503, 'CHAT_UNAVAILABLE', 'Chat is unavailable.');
    ok(res, { messages: openHistory(config.historyKey, session, history) });
  });

  router.post('/chat/messages', ...protect, limitMessages, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const session = await authorizeSession(req.user);
    const { message, history } = parseOrThrow(chatMessageBody, req.body, 400);
    const { provider, historyKey } = config;
    if (!provider || !historyKey) {
      ok(res, { status: 'error', error: { code: 'CHAT_UNAVAILABLE' } });
      return;
    }
    const previous = history ? openHistory(historyKey, session, history) : [];
    if (!previous) throw new ApiError(409, 'CHAT_HISTORY_INVALID', 'Chat history is unavailable.');
    if (pending.has(session.id)) {
      ok(res, { status: 'error', error: { code: 'CHAT_BUSY' } });
      return;
    }

    const disconnect = new AbortController();
    const abort = () => disconnect.abort();
    res.once('close', abort);
    pending.add(session.id);
    try {
      const signal = AbortSignal.any([disconnect.signal, AbortSignal.timeout(CHAT_DEADLINE_MS)]);
      const outcome = await answerChat(provider, catalog, req.user, previous, message, signal);
      if (disconnect.signal.aborted) return;
      await authorizeSession(req.user);
      if (outcome.status === 'error') {
        ok(res, outcome);
        return;
      }
      const sealed = sealHistory(historyKey, session, [
        ...previous,
        { role: 'user', content: message },
        { role: 'assistant', content: outcome.answer },
      ]);
      ok(res, { status: 'answered', ...sealed, omittedWords: outcome.omittedWords });
    } finally {
      pending.delete(session.id);
      res.off('close', abort);
    }
  });
  return router;
}
