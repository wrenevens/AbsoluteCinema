import { createContext, useContext } from 'react';
import { useParams } from 'react-router-dom';
import { ROLE_DESCRIPTIONS, ROLE_LABELS, ROLE_PERMISSIONS } from '@/admin/app/permissions';
import { branches, rooms } from '@/admin/api/dataset';
import { ErrorPage } from '@/pages/ErrorPage';

const AuthContext = createContext(null);

function defaultPathForRole(role) {
  return role === 'staff' ? '/admin/check-in' : '/admin/dashboard';
}

export function AuthProvider({ profile, children }) {
  const { role, cinemaId: branchId } = profile;
  const value = {
    profile,
    role,
    roleLabel: ROLE_LABELS[role],
    roleDescription: ROLE_DESCRIPTIONS[role],
    branchId,
    branchName: branches.find((branch) => branch.id === branchId)?.name,
    isBranchScoped: Boolean(branchId),
    defaultPath: defaultPathForRole(role),
    can: (permission) => ROLE_PERMISSIONS[role]?.includes(permission) ?? false,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth phải được dùng bên trong AuthProvider.');
  return context;
}

export function AccessDenied({ role, message }) {
  return (
    <ErrorPage
      status={403}
      description={
        message ??
        `Vai trò ${ROLE_LABELS[role] ?? role} chưa có quyền mở trang này. Hãy liên hệ quản trị viên nếu bạn cần quyền truy cập.`
      }
      action={{
        to: defaultPathForRole(role),
        label: role === 'staff' ? 'Về trang soát vé' : 'Về trang tổng quan',
      }}
    />
  );
}

export function RequirePermission({ permission, children }) {
  const { can, role } = useAuth();
  if (!can(permission)) return <AccessDenied role={role} />;
  return children;
}

export function PermissionGate({ permission, children, fallback = null }) {
  const { can } = useAuth();
  return can(permission) ? children : fallback;
}

/** Chặn truy cập trực tiếp vào bản ghi thuộc cụm rạp khác bằng URL. */
export function RequireBranchScope({ resource, children }) {
  const { role, branchId, branchName } = useAuth();
  const { id } = useParams();
  if (!branchId) return children;
  const ownerId = resource === 'branch' ? id : rooms.find((room) => room.id === id)?.branchId;
  if (ownerId && ownerId !== branchId) {
    return (
      <AccessDenied
        role={role}
        message={`Bạn chỉ được xem dữ liệu của ${branchName ?? 'cụm rạp được phân công'}.`}
      />
    );
  }
  return children;
}
