import type { ChatTurn } from './chat.schemas.js';

const HISTORY_BUDGET = 3500;
const TOOL_BUDGET = 1450;

function wordCount(text: string) {
  return text.match(/\S+/gu)?.length ?? 0;
}

export function trimContextText(text: string, budget: number) {
  if (Buffer.byteLength(JSON.stringify(text)) <= budget) {
    return { content: text, omittedWords: 0 };
  }
  let end = 0;
  for (const word of text.matchAll(/\S+/gu)) {
    const next = word.index + word[0].length;
    if (Buffer.byteLength(JSON.stringify(text.slice(0, next))) > budget) break;
    end = next;
  }
  return { content: text.slice(0, end), omittedWords: wordCount(text.slice(end)) };
}

export function historyContext(history: ChatTurn[]) {
  let first = history.length;
  let bytes = 2;
  // Keep the newest complete exchanges in chronological order.
  while (first >= 2) {
    const pairBytes = Buffer.byteLength(JSON.stringify(history.slice(first - 2, first)));
    if (bytes + pairBytes > HISTORY_BUDGET) break;
    first -= 2;
    bytes += pairBytes;
  }
  let clippedWords = 0;
  let messages = history.slice(first);
  if (messages.length === 0 && first >= 2) {
    first -= 2;
    messages = history.slice(first).map((turn) => {
      const clipped = trimContextText(turn.content, 1600);
      clippedWords += clipped.omittedWords;
      return { ...turn, content: clipped.content || '…' };
    });
  }
  return {
    messages,
    omittedWords:
      clippedWords +
      history.slice(0, first).reduce((sum, turn) => sum + wordCount(turn.content), 0),
  };
}

export function catalogContext<T extends Record<string, unknown>>(
  items: T[],
  pagination: { page: number; limit: number; totalItems: number; totalPages: number },
) {
  let omittedWords = 0;
  const rows = items.map((item) => {
    if (typeof item.description !== 'string') return item;
    const trimmed = trimContextText(item.description, 180);
    omittedWords += trimmed.omittedWords;
    return { ...item, description: trimmed.content };
  });
  function result(visible: T[], skipRows: boolean) {
    return JSON.stringify({
      pagination,
      items: visible,
      ...(omittedWords > 0 && {
        note: `Context truncated. Omitted ${omittedWords} words from this page.${skipRows ? ' Retry with a smaller limit for omitted rows.' : ''}`,
      }),
    });
  }
  let length = rows.length;
  let content = result(rows, false);
  while (Buffer.byteLength(JSON.stringify(content)) > TOOL_BUDGET && length > 0) {
    length -= 1;
    omittedWords += wordCount(Object.values(rows[length]).join(' '));
    content = result(rows.slice(0, length), true);
  }
  return { content, omittedWords };
}
