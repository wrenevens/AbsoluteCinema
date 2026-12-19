import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ChatMarkdown } from '../components/ChatMarkdown';
import { customerChatApi, type ChatTurn } from '../customer/api/chat';
import {
  getCustomerSessionId,
  subscribeToCustomerSession,
  withAccessToken,
} from '../features/auth/session';
import { clearChatHistory, loadChatHistory, saveChatHistory } from '../features/chat/history';
import { ApiError } from '../services/apiClient';
import '../styles/chat.css';

const maxMessageBytes = 2000;
const messagesByCode: Partial<Record<string, string>> = {
  CHAT_UNAVAILABLE: 'Trợ lý hiện chưa khả dụng.',
  CHAT_BUSY: 'Trợ lý đang xử lý một câu hỏi khác của bạn. Vui lòng thử lại.',
  LLM_RATE_LIMITED: 'Trợ lý đang quá tải. Vui lòng thử lại sau.',
  LLM_TIMEOUT: 'Trợ lý mất quá nhiều thời gian để trả lời. Vui lòng thử lại.',
  LLM_CONTEXT_LIMIT: 'Câu hỏi hoặc dữ liệu tra cứu quá dài. Hãy thử hỏi cụ thể hơn.',
  LLM_TOOL_LIMIT: 'Câu hỏi cần quá nhiều lượt tra cứu. Hãy chia thành các câu hỏi nhỏ hơn.',
  RATE_LIMIT_EXCEEDED: 'Bạn đã gửi quá nhiều câu hỏi. Vui lòng thử lại sau ít phút.',
  FORBIDDEN: 'Tài khoản của bạn không có quyền dùng trợ lý.',
  VALIDATION_ERROR: 'Vui lòng kiểm tra độ dài câu hỏi và thử lại.',
};

function chatError(code?: string) {
  return (code && messagesByCode[code]) || 'Trợ lý chưa trả lời được. Vui lòng thử lại.';
}

function Conversation({ sessionId }: { sessionId: string }) {
  const [initial] = useState(() => loadChatHistory(sessionId));
  const history = useRef(initial);
  const request = useRef<AbortController | null>(null);
  const latestReply = useRef<HTMLLIElement>(null);
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [omitted, setOmitted] = useState(0);
  const [restoring, setRestoring] = useState(Boolean(initial));
  const [sending, setSending] = useState(false);
  const [restoreFailed, setRestoreFailed] = useState(false);
  const [restoreAttempt, setRestoreAttempt] = useState(0);

  useEffect(() => {
    if (!initial) return;
    const controller = new AbortController();
    void customerChatApi
      .restore(sessionId, initial, controller.signal)
      .then(
        ({ messages: restored }) => {
          if (controller.signal.aborted || getCustomerSessionId() !== sessionId) return;
          if (restored) {
            setMessages(restored);
          } else {
            history.current = undefined;
            clearChatHistory();
          }
        },
        () => {
          if (!controller.signal.aborted && getCustomerSessionId() === sessionId) {
            setRestoreFailed(true);
          }
        },
      )
      .finally(() => {
        if (!controller.signal.aborted) setRestoring(false);
      });
    return () => controller.abort();
  }, [initial, restoreAttempt, sessionId]);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    latestReply.current?.scrollIntoView({ block: 'nearest' });
  }, [messages]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = draft.trim();
    if (request.current || restoring || restoreFailed || !question) return;
    if (new TextEncoder().encode(JSON.stringify(question)).length > maxMessageBytes + 2) {
      setError('Câu hỏi quá dài. Vui lòng rút ngắn nội dung.');
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setError('');
    setSending(true);
    const isCurrent = () => !controller.signal.aborted && getCustomerSessionId() === sessionId;
    try {
      const result = await customerChatApi.send(
        sessionId,
        question,
        history.current,
        controller.signal,
      );
      if (!isCurrent()) return;
      if (result.status === 'error') {
        setError(chatError(result.error.code));
        return;
      }
      history.current = result.history;
      saveChatHistory(sessionId, result.history);
      setMessages(result.messages);
      setOmitted(result.omittedWords);
      setDraft('');
    } catch (cause) {
      if (!isCurrent()) return;
      const code = cause instanceof ApiError ? cause.code : undefined;
      if (code === 'CHAT_HISTORY_INVALID') {
        history.current = undefined;
        clearChatHistory();
        setMessages([]);
        setOmitted(0);
      }
      setError(chatError(code));
    } finally {
      request.current = null;
      if (isCurrent()) setSending(false);
    }
  }

  return (
    <>
      <p className="chat-page__hint">
        Hỏi về phim, lịch chiếu, rạp hoặc giá. Nội dung cần thiết để trả lời được gửi tới nhà cung
        cấp AI. Vui lòng tránh nhập thông tin cá nhân hoặc thanh toán.
      </p>
      {restoring && <p role="status">Đang tải cuộc trò chuyện…</p>}
      {restoreFailed && (
        <p role="alert">
          Không tải được cuộc trò chuyện.{' '}
          <button
            type="button"
            className="cinema-control"
            onClick={() => {
              setRestoring(true);
              setRestoreFailed(false);
              setRestoreAttempt((attempt) => attempt + 1);
            }}
          >
            Thử lại
          </button>
        </p>
      )}
      <ol className="chat-page__messages" aria-label="Cuộc trò chuyện" aria-live="polite">
        {messages.map((turn, index) => (
          <li
            key={index}
            className={`chat-page__turn chat-page__turn--${turn.role}`}
            ref={index === messages.length - 1 ? latestReply : undefined}
          >
            <strong>{turn.role === 'user' ? 'Bạn' : 'Trợ lý'}</strong>
            {turn.role === 'assistant' ? (
              <ChatMarkdown content={turn.content} />
            ) : (
              <p>{turn.content}</p>
            )}
          </li>
        ))}
      </ol>
      {omitted > 0 && (
        <p className="chat-page__hint">Đã lược {omitted} từ khỏi dữ liệu gửi cho trợ lý.</p>
      )}
      {error && (
        <p role="alert" className="chat-page__error">
          {error}
        </p>
      )}
      <form className="chat-page__form" onSubmit={(event) => void send(event)}>
        <label htmlFor="chat-question">Câu hỏi của bạn</label>
        <textarea
          id="chat-question"
          rows={3}
          value={draft}
          maxLength={2000}
          disabled={sending || restoring || restoreFailed}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button
          className="cinema-control cinema-control--primary"
          disabled={!draft.trim() || sending || restoring || restoreFailed}
        >
          {sending ? 'Đang trả lời…' : 'Gửi câu hỏi'}
        </button>
      </form>
    </>
  );
}

export function ChatPage() {
  const sessionId = useSyncExternalStore(subscribeToCustomerSession, getCustomerSessionId);
  const [checking, setChecking] = useState(!sessionId);
  const [checkError, setCheckError] = useState(false);

  useEffect(() => {
    let active = true;
    void withAccessToken(() => Promise.resolve())
      .catch((cause: unknown) => {
        if (active && (!(cause instanceof ApiError) || cause.status !== 401)) setCheckError(true);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="chat-page">
      <h1>Trợ lý Absolute Cinema</h1>
      {sessionId ? (
        <Conversation key={sessionId} sessionId={sessionId} />
      ) : checking ? (
        <p role="status">Đang kiểm tra phiên đăng nhập…</p>
      ) : checkError ? (
        <p role="alert">Không thể kiểm tra phiên đăng nhập. Vui lòng tải lại trang.</p>
      ) : (
        <p>
          Vui lòng{' '}
          <Link to="/login" state={{ returnTo: '/chat' }}>
            đăng nhập
          </Link>{' '}
          để trò chuyện.
        </p>
      )}
    </section>
  );
}
