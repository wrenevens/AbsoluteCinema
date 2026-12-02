export function ProfileAvatar({ size }: { size: number }) {
  return (
    <img
      className="profile-avatar"
      src="/images/demo/avatar.png"
      width={size}
      height={size}
      alt=""
    />
  );
}
