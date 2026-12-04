import { Link } from 'react-router-dom';

export function AccountActions({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="account-actions">
      <Link className="cinema-control" to="/account/change-password" onClick={onNavigate}>
        Đổi mật khẩu
      </Link>
      <p>Chỉnh sửa hồ sơ chưa khả dụng.</p>
    </div>
  );
}
