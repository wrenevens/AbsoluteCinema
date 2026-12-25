import { setTimeout as wait } from 'node:timers/promises';
import { z } from 'zod';
import type { AuthUser } from '../auth/auth.types.js';
import { catalogTools, type ChatCatalog } from './chat-catalog.js';
import { historyContext } from './chat-context.js';
import { SYSTEM_PROMPT } from './chat-prompt.js';
import type { ChatErrorCode, ChatTurn } from './chat.schemas.js';

export type ChatProvider = { baseUrl: string; apiKey: string; model: string };
const MAX_REQUEST_BYTES = 16_384;
const MAX_RESPONSE_BYTES = 65_536;
const MAX_TOOL_CALLS = 5;
const MAX_COMPLETION_TOKENS = 1024;
export const CHAT_DEADLINE_MS = 25_000;
const PROVIDER_ATTEMPT_TIMEOUT_MS = 8_000;
const RETRY_DELAYS_MS = [200, 400, 800];
const localDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
const INTERNAL_TOOL_DETAILS =
  /\b(?:search_catalog|get_catalog_details|tool_calls?|tool_call_id|movieSort|INVALID_TOOL_ARGUMENTS)\b|<\/?(?:tool_call|tool_response|function_call)\b/iu;
const EXTRA_ANSWER_LABEL =
  /^(?:lưu ý|ghi chú|notes?|disclaimer|câu trả lời nhanh|quick answer)[*_]*(?:\s*[:：]|\s*$)/iu;

function hasExtraAnswerContent(answer: string) {
  return (
    INTERNAL_TOOL_DETAILS.test(answer) ||
    answer
      .split('\n')
      .some((line) =>
        EXTRA_ANSWER_LABEL.test(line.replace(/^[#>*_+\-\s\p{Extended_Pictographic}\uFE0F]+/u, '')),
      )
  );
}

const toolCall = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
  type: z.literal('function'),
  function: z.object({
    name: z.string().max(64),
    arguments: z.string().refine((text) => Buffer.byteLength(JSON.stringify(text)) <= 550),
  }),
});
const completion = z.object({
  choices: z.tuple([
    z.object({
      finish_reason: z.enum(['stop', 'tool_calls']),
      message: z.object({
        role: z.literal('assistant'),
        content: z.string().nullable().optional(),
        tool_calls: z.array(toolCall).nullish(),
      }),
    }),
  ]),
});

type ProviderMessage =
  | ChatTurn
  | { role: 'assistant'; content: null; tool_calls: z.infer<typeof toolCall>[] }
  | { role: 'tool'; content: string; tool_call_id: string };

function fail(code: ChatErrorCode) {
  return { status: 'error' as const, error: { code } };
}

async function readCompletion(response: Response) {
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_RESPONSE_BYTES) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  try {
    return completion.parse(JSON.parse(Buffer.concat(chunks).toString('utf8'))).choices[0];
  } catch {
    return null;
  }
}

function retryAfterMs(value: string | null) {
  if (!value) return 0;
  const delay = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now();
  return Number.isFinite(delay) ? Math.max(0, delay) : 0;
}

type ProviderAttempt =
  | { choice: NonNullable<Awaited<ReturnType<typeof readCompletion>>> }
  | { code: ChatErrorCode; retryDelay?: number };

async function requestCompletion(
  provider: ChatProvider,
  body: string,
  signal: AbortSignal,
): Promise<ProviderAttempt> {
  const attemptSignal = AbortSignal.any([signal, AbortSignal.timeout(PROVIDER_ATTEMPT_TIMEOUT_MS)]);
  try {
    const response = await fetch(`${provider.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${provider.apiKey}`, 'Content-Type': 'application/json' },
      body,
      redirect: 'error',
      signal: attemptSignal,
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      const { status } = response;
      return {
        code: status === 429 ? 'LLM_RATE_LIMITED' : 'LLM_UNAVAILABLE',
        retryDelay:
          status === 408 || status === 429 || status >= 500
            ? retryAfterMs(response.headers.get('Retry-After'))
            : undefined,
      };
    }
    const choice = await readCompletion(response);
    return choice ? { choice } : { code: 'LLM_INVALID_RESPONSE', retryDelay: 0 };
  } catch {
    if (signal.aborted) return { code: 'LLM_TIMEOUT' };
    return { code: attemptSignal.aborted ? 'LLM_TIMEOUT' : 'LLM_UNAVAILABLE', retryDelay: 0 };
  }
}

function parseArgs(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export async function answerChat(
  provider: ChatProvider,
  catalog: ChatCatalog,
  user: AuthUser | undefined,
  history: ChatTurn[],
  question: string,
  signal: AbortSignal,
) {
  const context = historyContext(history);
  let omittedWords = context.omittedWords;
  const systemPrompt = `${SYSTEM_PROMPT}\nToday's date in Vietnam is ${localDate.format(new Date())}.`;
  const messages: ProviderMessage[] = [
    ...context.messages,
    {
      role: 'user',
      content: omittedWords
        ? `[Conversation context truncated. Omitted ${omittedWords} words.]\n\n${question}`
        : question,
    },
  ];
  let remaining = MAX_TOOL_CALLS;
  let rewritingAnswer = false;
  const seenCalls = new Set<string>();
  let retries = 0;
  const deadline = performance.now() + CHAT_DEADLINE_MS;

  async function retry(providerDelay = 0) {
    const backoff = RETRY_DELAYS_MS[retries];
    if (backoff === undefined || signal.aborted) return false;
    const delay = Math.max(backoff, providerDelay);
    if (performance.now() + delay >= deadline) return false;
    retries++;
    try {
      await wait(delay, undefined, { signal });
      return true;
    } catch {
      return false;
    }
  }

  const reject = (code: ChatErrorCode) => fail(signal.aborted ? 'LLM_TIMEOUT' : code);

  while (!signal.aborted) {
    const canLookUp = remaining > 0 && !rewritingAnswer;
    const instruction = canLookUp
      ? `At most ${remaining} catalog calls remain. Batch related IDs and answer as soon as you have enough information.`
      : 'Answer now using the available results. State any missing facts briefly in the answer. Omit tool details, generic headings, notes and closing remarks.';
    const body = JSON.stringify({
      model: provider.model,
      messages: [{ role: 'system', content: `${systemPrompt}\n${instruction}` }, ...messages],
      tools: catalogTools,
      tool_choice: canLookUp ? 'auto' : 'none',
      max_completion_tokens: MAX_COMPLETION_TOKENS,
    });
    if (Buffer.byteLength(body) > MAX_REQUEST_BYTES) return fail('LLM_CONTEXT_LIMIT');

    const attempt = await requestCompletion(provider, body, signal);
    if ('code' in attempt) {
      if (attempt.retryDelay !== undefined && (await retry(attempt.retryDelay))) continue;
      return reject(attempt.code);
    }
    const { choice } = attempt;
    const { content, tool_calls: calls } = choice.message;
    if (!calls?.length) {
      const answer = content?.trim();
      if (choice.finish_reason !== 'stop' || !answer || answer.length > 6000) {
        if (await retry()) continue;
        return reject('LLM_INVALID_RESPONSE');
      }
      if (hasExtraAnswerContent(answer)) {
        rewritingAnswer = true;
        if (await retry()) continue;
        return reject('LLM_INVALID_RESPONSE');
      }
      return { status: 'answered' as const, answer, omittedWords };
    }
    // Keep the assistant's calls and tool replies paired when the model asks for too many.
    const acceptedCalls = calls.slice(0, remaining);
    const acceptedIds = new Set(acceptedCalls.map(({ id }) => id));
    if (
      !canLookUp ||
      choice.finish_reason !== 'tool_calls' ||
      acceptedIds.size !== acceptedCalls.length ||
      [...acceptedIds].some((id) => seenCalls.has(id))
    ) {
      if (await retry()) continue;
      return reject('LLM_INVALID_RESPONSE');
    }
    remaining -= acceptedCalls.length;
    messages.push({ role: 'assistant', content: null, tool_calls: acceptedCalls });
    for (const call of acceptedCalls) {
      if (signal.aborted) return fail('LLM_TIMEOUT');
      seenCalls.add(call.id);
      const result = await catalog(user, call.function.name, parseArgs(call.function.arguments));
      omittedWords += result.omittedWords;
      messages.push({ role: 'tool', tool_call_id: call.id, content: result.content });
    }
  }
  return fail('LLM_TIMEOUT');
}
