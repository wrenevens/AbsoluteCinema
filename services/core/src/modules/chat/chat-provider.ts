import { z } from 'zod';
import type { AuthUser } from '../auth/auth.types.js';
import { catalogTool, type ChatCatalog } from './chat-catalog.js';
import { historyContext } from './chat-context.js';
import { SYSTEM_PROMPT } from './chat-prompt.js';
import type { ChatErrorCode, ChatTurn } from './chat.schemas.js';

export type ChatProvider = { baseUrl: string; apiKey: string; model: string };
const MAX_REQUEST_BYTES = 16_384;
const MAX_RESPONSE_BYTES = 65_536;
const MAX_TOOL_CALLS = 3;
const MAX_COMPLETION_TOKENS = 1024;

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
        tool_calls: z.array(toolCall).optional(),
      }),
    }),
  ]),
});

type ProviderMessage =
  | ChatTurn
  | { role: 'system'; content: string }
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
  const messages: ProviderMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...context.messages,
    {
      role: 'user',
      content: omittedWords
        ? `[Conversation context truncated. Omitted ${omittedWords} words.]\n\n${question}`
        : question,
    },
  ];
  let remaining = MAX_TOOL_CALLS;
  const seenCalls = new Set<string>();

  while (!signal.aborted) {
    const body = JSON.stringify({
      model: provider.model,
      messages,
      tools: [catalogTool],
      tool_choice: remaining > 0 ? 'auto' : 'none',
      max_completion_tokens: MAX_COMPLETION_TOKENS,
    });
    if (Buffer.byteLength(body) > MAX_REQUEST_BYTES) return fail('LLM_CONTEXT_LIMIT');

    let choice: Awaited<ReturnType<typeof readCompletion>>;
    try {
      const response = await fetch(`${provider.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${provider.apiKey}`, 'Content-Type': 'application/json' },
        body,
        redirect: 'error',
        signal,
      });
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined);
        return fail(response.status === 429 ? 'LLM_RATE_LIMITED' : 'LLM_UNAVAILABLE');
      }
      choice = await readCompletion(response);
    } catch {
      return fail(signal.aborted ? 'LLM_TIMEOUT' : 'LLM_UNAVAILABLE');
    }

    if (!choice) return fail('LLM_INVALID_RESPONSE');
    const { content, tool_calls: calls } = choice.message;
    if (!calls?.length) {
      const answer = content?.trim();
      if (choice.finish_reason !== 'stop' || !answer || answer.length > 6000) {
        return fail('LLM_INVALID_RESPONSE');
      }
      return { status: 'answered' as const, answer, omittedWords };
    }
    if (choice.finish_reason !== 'tool_calls') return fail('LLM_INVALID_RESPONSE');
    if (calls.length > remaining) return fail('LLM_TOOL_LIMIT');
    remaining -= calls.length;
    messages.push({ role: 'assistant', content: null, tool_calls: calls });
    for (const call of calls) {
      if (seenCalls.has(call.id)) return fail('LLM_INVALID_RESPONSE');
      if (signal.aborted) return fail('LLM_TIMEOUT');
      seenCalls.add(call.id);
      const result = await catalog(user, call.function.name, parseArgs(call.function.arguments));
      omittedWords += result.omittedWords;
      messages.push({ role: 'tool', tool_call_id: call.id, content: result.content });
    }
  }
  return fail('LLM_TIMEOUT');
}
