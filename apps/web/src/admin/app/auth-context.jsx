import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ROLE_DESCRIPTIONS, ROLE_LABELS, ROLE_PERMISSIONS } from '@/admin/app/permissions';
import { branches, findBranchId, getBranchIdForRole } from '@/admin/api/dataset';
import { ErrorPage } from '@/pages/ErrorPage';

const STORAGE_KEY = 'abscinema-demo-role';
const VALID_ROLES = Object.keys(ROLE_PERMISSIONS);

/** Trang mở đầu sau khi đăng nhập theo từng vai trò. */
export function defaultPathForRole(role) {
  return role === 'staff' ? '/admin/check-in' : '/admin/dashboard';
}

function readInitialRole() {
  if (typeof window === 'undefined') return 'admin';
  const stored = window.localStorage.getItem(STORAGE_KEY);
  return VALID_ROLES.includes(stored) ? stored : 'admin';
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [role, setRoleState] = useState(readInitialRole);
  const [profile, setProfile] = useState(null);

  const setRole = useCallback((nextRole) => {
    if (!VALID_ROLES.includes(nextRole)) return;
    setRoleState(nextRole);
    window.localStorage.setItem(STORAGE_KEY, nextRole);
  }, []);

  const can = useCallback(
    (permission) => Boolean(permission && ROLE_PERMISSIONS[role]?.includes(permission)),
    [role],
  );

  const value = useMemo(() => {
    const branchId = getBranchIdForRole(role);
    return {
      role,
      profile,
      setProfile: (user) => {
        setProfile(user);
        if (user) setRoleState(user.role);
      },
      roleLabel: ROLE_LABELS[role],
      roleDescription: ROLE_DESCRIPTIONS[role],
      permissions: ROLE_PERMISSIONS[role],
      branchId,
      branchName: branches.find((branch) => branch.id === branchId)?.name ?? null,
      isBranchScoped: Boolean(branchId),
      defaultPath: defaultPathForRole(role),
      setRole,
      can,
    };
  }, [can, role, setRole, profile]);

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
  const ownerId = resource ? findBranchId(resource, id) : branchId;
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
