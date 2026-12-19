import { getCustomerSessionId, withAccessToken } from '../../features/auth/session';
import { ApiError } from '../../services/apiClient';
import { readCoreData } from './core';

export type ChatTurn = { role: 'user' | 'assistant'; content: string };
type ChatResult =
  | { status: 'answered'; history: string; messages: ChatTurn[]; omittedWords: number }
  | { status: 'error'; error: { code: string } };

function postChat<T>(path: string, sessionId: string, body: object, signal: AbortSignal) {
  return withAccessToken((token) => {
    if (getCustomerSessionId() !== sessionId) throw new ApiError(403, 'SESSION_CHANGED');
    return readCoreData<T>(path, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      cache: 'no-store',
      signal,
    });
  });
}

export const customerChatApi = {
  restore(sessionId: string, history: string, signal: AbortSignal) {
    return postChat<{ messages: ChatTurn[] | null }>(
      '/chat/history',
      sessionId,
      { history },
      signal,
    );
  },
  send(sessionId: string, message: string, history: string | undefined, signal: AbortSignal) {
    return postChat<ChatResult>('/chat/messages', sessionId, { message, history }, signal);
  },
};
