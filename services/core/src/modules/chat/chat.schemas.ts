import { z } from 'zod';

export const MAX_HISTORY_BYTES = 160_000;

const history = z
  .string()
  .min(1)
  .max(215_000)
  .regex(/^[A-Za-z0-9_-]+$/);
export const chatHistoryBody = z.strictObject({ history });
export const chatMessageBody = z.strictObject({
  message: z
    .string()
    .trim()
    .min(1)
    .max(2000)
    .refine((text) => Buffer.byteLength(JSON.stringify(text)) <= 2002),
  history: history.optional(),
});

export const chatTurn = z.strictObject({
  role: z.enum(['user', 'assistant']),
  content: z.string().min(1).max(6000),
});
export const chatTurns = z.array(chatTurn).max(100);

export const chatCodes = [
  'CHAT_UNAVAILABLE',
  'CHAT_BUSY',
  'LLM_TIMEOUT',
  'LLM_RATE_LIMITED',
  'LLM_UNAVAILABLE',
  'LLM_INVALID_RESPONSE',
  'LLM_TOOL_LIMIT',
  'LLM_CONTEXT_LIMIT',
] as const;
export type ChatErrorCode = (typeof chatCodes)[number];
export type ChatTurn = z.infer<typeof chatTurn>;

export const chatHistoryResponse = z.strictObject({ messages: chatTurns.nullable() });
export const chatMessageResponse = z.discriminatedUnion('status', [
  z.strictObject({
    status: z.literal('answered'),
    history,
    messages: chatTurns,
    omittedWords: z.int().nonnegative(),
  }),
  z.strictObject({
    status: z.literal('error'),
    error: z.strictObject({ code: z.enum(chatCodes) }),
  }),
]);
