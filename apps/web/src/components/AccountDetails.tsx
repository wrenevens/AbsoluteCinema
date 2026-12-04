import type { Profile } from '../features/auth/session';

export function AccountDetails({ profile }: { profile: Profile }) {
  return (
    <dl className="account-details">
      <div>
        <dt>Họ và tên</dt>
        <dd>{profile.fullName || 'Chưa cập nhật'}</dd>
      </div>
      <div>
        <dt>Email</dt>
        <dd>{profile.email}</dd>
      </div>
      <div>
        <dt>Số điện thoại</dt>
        <dd>{profile.phoneNumber || 'Chưa cập nhật'}</dd>
      </div>
    </dl>
  );
}
