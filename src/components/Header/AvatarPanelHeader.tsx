import { ProfileAvatar } from './ProfileAvatar';

export function AvatarPanelHeader({
  name,
  role,
  onClose,
}: {
  name: string;
  role: string;
  onClose: () => void;
}) {
  return (
    <div className="avatar-panel__header">
      <button
        className="avatar-panel__icon-button avatar-panel__close"
        type="button"
        aria-label="Đóng cửa sổ tài khoản"
        onClick={onClose}
      />
      <div className="avatar-panel__identity">
        <div>
          <p className="avatar-panel__name">{name}</p>
          <p className="avatar-panel__role">{role}</p>
        </div>
        <ProfileAvatar size={72} />
      </div>
    </div>
  );
}
