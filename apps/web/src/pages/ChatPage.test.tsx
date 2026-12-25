// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { customerAuthApi } from '../customer/api/auth';
import { customerChatApi } from '../customer/api/chat';
import { loadChatHistory, saveChatHistory } from '../features/chat/history';
import { ChatPage } from './ChatPage';

vi.mock('../customer/api/auth', () => ({
  customerAuthApi: { refresh: vi.fn() },
}));
vi.mock('../customer/api/chat', () => ({
  customerChatApi: { restore: vi.fn(), send: vi.fn() },
}));

const sessionId = 'test-session';

function changeBrowserSession(id: string | null) {
  act(() => {
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'absolute-cinema:auth-change',
        newValue: JSON.stringify({ id }),
      }),
    );
  });
}

afterEach(() => {
  cleanup();
  changeBrowserSession(null);
  sessionStorage.clear();
  vi.resetAllMocks();
});

function openChat() {
  vi.mocked(customerAuthApi.refresh).mockResolvedValue({
    accessToken: 'token',
    sessionId,
    expiresIn: 900,
    tokenType: 'Bearer',
  });
  return render(
    <MemoryRouter>
      <ChatPage />
    </MemoryRouter>,
  );
}

it('skips empty history and displays provider business errors while keeping the draft', async () => {
  vi.mocked(customerChatApi.send).mockResolvedValue({
    status: 'error',
    error: { code: 'LLM_RATE_LIMITED' },
  });
  openChat();
  const input = await screen.findByLabelText<HTMLTextAreaElement>('Câu hỏi của bạn');
  fireEvent.change(input, { target: { value: 'Lịch chiếu hôm nay?' } });
  fireEvent.click(screen.getByRole('button', { name: 'Gửi câu hỏi' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Trợ lý đang quá tải');
  expect(input.value).toBe('Lịch chiếu hôm nay?');
  expect(customerChatApi.restore).not.toHaveBeenCalled();
  expect(customerChatApi.send).toHaveBeenCalledWith(
    sessionId,
    'Lịch chiếu hôm nay?',
    undefined,
    expect.any(AbortSignal),
  );
});

it('restores only the ciphertext and clears the saved and rendered chat when the login changes', async () => {
  saveChatHistory(sessionId, 'encrypted-history');
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: vi.fn(),
  });
  vi.mocked(customerChatApi.restore).mockResolvedValue({
    messages: [{ role: 'assistant', content: 'Câu trả lời cũ' }],
  });
  openChat();
  await screen.findByText('Câu trả lời cũ');
  expect(customerChatApi.restore).toHaveBeenCalledWith(
    sessionId,
    'encrypted-history',
    expect.any(AbortSignal),
  );

  changeBrowserSession(null);
  await waitFor(() => expect(screen.queryByText('Câu trả lời cũ')).toBeNull());
  expect(loadChatHistory(sessionId)).toBeUndefined();
  expect(screen.getByRole('link', { name: 'đăng nhập' }).getAttribute('href')).toBe('/login');
  vi.restoreAllMocks();
});

it('shows the reply without attaching a context-truncation note', async () => {
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: vi.fn(),
  });
  vi.mocked(customerChatApi.send).mockResolvedValue({
    status: 'answered',
    history: 'encrypted-history',
    messages: [
      { role: 'user', content: 'Giá ghế thường?' },
      { role: 'assistant', content: 'Ghế thường giá 55.000 đồng.' },
    ],
    omittedWords: 12,
  });
  openChat();
  const input = await screen.findByLabelText('Câu hỏi của bạn');
  fireEvent.change(input, { target: { value: 'Giá ghế thường?' } });
  fireEvent.click(screen.getByRole('button', { name: 'Gửi câu hỏi' }));

  expect(await screen.findByText('Ghế thường giá 55.000 đồng.')).toBeTruthy();
  expect(screen.queryByText(/Đã lược 12 từ/)).toBeNull();
});

it('renders assistant Markdown while keeping user text literal and ignoring unsafe markup', async () => {
  saveChatHistory(sessionId, 'encrypted-history');
  vi.mocked(customerChatApi.restore).mockResolvedValue({
    messages: [
      { role: 'user', content: '**Giá vé?**' },
      {
        role: 'assistant',
        content: [
          '**Giá vé hôm nay**',
          '',
          '| Hạng ghế | Giá |',
          '| --- | --- |',
          '| Thường | 55.000 đồng |',
          '',
          '- [Tra cứu vé](/lookup)',
          '- [Liên kết không hợp lệ](javascript:void(0))',
          '- ![Ảnh](https://example.test/poster.png)',
          '',
          '<div id="raw-markup">HTML thô</div>',
        ].join('\n'),
      },
    ],
  });

  openChat();

  expect((await screen.findByText('Giá vé hôm nay')).tagName).toBe('STRONG');
  expect(screen.getByText('**Giá vé?**').tagName).toBe('P');
  expect(screen.getByRole('table').textContent).toContain('55.000 đồng');
  expect(screen.getByRole('link', { name: 'Tra cứu vé' }).getAttribute('href')).toBe('/lookup');
  expect(screen.queryByRole('link', { name: 'Liên kết không hợp lệ' })).toBeNull();
  expect(screen.queryByRole('img')).toBeNull();
  expect(document.getElementById('raw-markup')).toBeNull();
});
