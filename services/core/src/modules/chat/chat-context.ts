import type { ChatTurn } from './chat.schemas.js';

const HISTORY_BUDGET = 3500;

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

const textBudgets: Record<string, number> = {
  title: 170,
  name: 170,
  movieTitle: 135,
  cinemaName: 135,
  address: 240,
  actors: 200,
  description: 400,
};

export function catalogContext(
  items: Record<string, unknown>[],
  metadata: Record<string, unknown>,
) {
  let omittedWords = 0;
  const rows = items.map((item) =>
    Object.fromEntries(
      Object.entries(item).map(([key, value]) => {
        if (typeof value !== 'string' || key === 'id') return [key, value];
        const trimmed = trimContextText(value, textBudgets[key] ?? 150);
        omittedWords += trimmed.omittedWords;
        return [key, trimmed.omittedWords ? `${trimmed.content}…` : trimmed.content];
      }),
    ),
  );
  return {
    content: JSON.stringify({ items: rows, ...metadata }),
    omittedWords,
  };
}
