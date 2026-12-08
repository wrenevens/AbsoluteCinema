import { CircleAlert, KeyRound, ServerOff, ShieldX, TicketX } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom';
import { ApiError } from '../services/apiClient';
import '../styles/error-page.css';

const errorPages = {
  401: {
    icon: KeyRound,
    title: 'Cần đăng nhập',
    description: 'Hãy đăng nhập để tiếp tục truy cập trang này.',
  },
  403: {
    icon: ShieldX,
    title: 'Không có quyền truy cập',
    description: 'Hãy liên hệ quản trị viên nếu bạn cần quyền mở trang này.',
  },
  404: {
    icon: TicketX,
    title: 'Không tìm thấy trang',
    description: 'Trang này có thể đã được chuyển đi hoặc địa chỉ bạn nhập chưa chính xác.',
  },
  500: {
    icon: CircleAlert,
    title: 'Đã xảy ra lỗi',
    description: 'Hệ thống gặp sự cố khi tải trang. Bạn có thể thử lại sau ít phút.',
  },
  503: {
    icon: ServerOff,
    title: 'Dịch vụ tạm thời gián đoạn',
    description: 'Dịch vụ hiện chưa phản hồi. Vui lòng quay lại sau ít phút.',
  },
} as const;

type ErrorStatus = keyof typeof errorPages;
type ErrorLink = { to: string; label: string };

export function ErrorPage({
  status,
  title,
  description,
  action = status === 401
    ? { to: '/login', label: 'Đăng nhập' }
    : { to: '/', label: 'Về trang chủ' },
  onRetry,
}: {
  status: ErrorStatus;
  title?: string;
  description?: ReactNode;
  action?: ErrorLink;
  onRetry?: () => void;
}) {
  const titleId = useId();
  const { icon: Icon, title: defaultTitle, description: defaultDescription } = errorPages[status];

  return (
    <section className="error-page" aria-labelledby={titleId}>
      <div className="error-page__card">
        <div className="error-page__status">
          <Icon aria-hidden="true" />
          <p>
            <span className="sr-only">Mã lỗi </span>
            {status}
          </p>
        </div>
        <div className="error-page__content">
          <h1 id={titleId}>{title ?? defaultTitle}</h1>
          <p>{description ?? defaultDescription}</p>
          <div className="error-page__actions">
            {onRetry && (
              <button
                className="cinema-control cinema-control--primary"
                type="button"
                onClick={onRetry}
              >
                Thử lại
              </button>
            )}
            <Link
              className={onRetry ? 'cinema-control' : 'cinema-control cinema-control--primary'}
              to={action.to}
            >
              {action.label}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function isErrorStatus(status: number): status is ErrorStatus {
  return Object.hasOwn(errorPages, status);
}

export function RouteErrorPage({ action }: { action?: ErrorLink }) {
  const error = useRouteError();
  const status = isRouteErrorResponse(error) || error instanceof ApiError ? error.status : 500;
  const visibleStatus = isErrorStatus(status) ? status : 500;
  const retry = visibleStatus === 500 || visibleStatus === 503;

  return (
    <main className="error-page-shell">
      <ErrorPage
        status={visibleStatus}
        action={action}
        onRetry={retry ? () => window.location.reload() : undefined}
      />
    </main>
  );
}
