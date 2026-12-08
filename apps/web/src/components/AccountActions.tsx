import { Link } from 'react-router-dom';

export function AccountActions({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="account-actions">
      <Link className="cinema-control" to="/account/edit" onClick={onNavigate}>
        Chỉnh sửa hồ sơ
      </Link>
      <Link className="cinema-control" to="/account/bookings" onClick={onNavigate}>
        Lịch sử mua vé
      </Link>
      <Link className="cinema-control" to="/account/change-password" onClick={onNavigate}>
        Đổi mật khẩu
      </Link>
    </div>
  );
}
