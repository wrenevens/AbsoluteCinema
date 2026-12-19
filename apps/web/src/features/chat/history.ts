const historyKey = 'absolute-cinema:chat-history';

type StoredHistory = { sessionId: string; ciphertext: string };

function storedHistory(): StoredHistory | null {
  try {
    const entry: unknown = JSON.parse(sessionStorage.getItem(historyKey) ?? 'null');
    if (
      entry &&
      typeof entry === 'object' &&
      'sessionId' in entry &&
      'ciphertext' in entry &&
      typeof entry.sessionId === 'string' &&
      typeof entry.ciphertext === 'string'
    ) {
      return { sessionId: entry.sessionId, ciphertext: entry.ciphertext };
    }
  } catch {
    // Storage can be disabled or contain an invalid entry.
  }
  return null;
}

export function clearChatHistory() {
  try {
    sessionStorage.removeItem(historyKey);
  } catch {
    // In-memory chat remains usable when storage is disabled.
  }
}

export function loadChatHistory(sessionId: string | null): string | undefined {
  const entry = storedHistory();
  if (sessionId && entry?.sessionId === sessionId) return entry.ciphertext;
  clearChatHistory();
}

export function saveChatHistory(sessionId: string, ciphertext: string) {
  try {
    sessionStorage.setItem(historyKey, JSON.stringify({ sessionId, ciphertext }));
  } catch {
    clearChatHistory();
  }
}
