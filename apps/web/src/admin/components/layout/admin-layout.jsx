import { useSignOut } from '@/features/auth/session';
import { HttpAdminGate } from './http-admin-gate';
import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Dialog } from 'radix-ui';
import {
  Clapperboard,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import { useAuth } from '@/admin/app/auth-context';
import { navigationGroups, getRouteMeta } from '@/admin/app/navigation';
import { ROLE_LABELS } from '@/admin/app/permissions';
import { cn } from '@/admin/lib/utils';

const desktopSidebarQuery = '(min-width: 64rem)';

function VisibleNavigation({ collapsed, onNavigate }) {
  const { can } = useAuth();
  const location = useLocation();

  const groups = navigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => can(item.permission)),
    }))
    .filter((group) => group.items.length > 0);

  const activePath = groups
    .flatMap((group) => group.items)
    .map((item) => item.to)
    .filter((path) => location.pathname === path || location.pathname.startsWith(`${path}/`))
    .sort((a, b) => b.length - a.length)[0];

  return (
    <nav aria-label="Điều hướng quản trị" className="flex-1 overflow-y-auto px-2 pb-4">
      {groups.map((group) => (
        <div key={group.label} className="mb-6">
          <p
            className={cn(
              'mb-2 flex h-8 items-center px-2 text-xs font-medium text-neutral-600',
              collapsed && 'lg:hidden',
            )}
          >
            {group.label}
          </p>
          <ul className="space-y-1">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = item.to === activePath;

              return (
                <li key={item.label}>
                  <Link
                    to={item.to}
                    title={collapsed ? item.label : undefined}
                    aria-label={item.label}
                    aria-current={active ? 'page' : undefined}
                    onClick={onNavigate}
                    className={cn(
                      'flex h-(--control-height) items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors',
                      collapsed && 'lg:justify-center lg:px-0',
                      active
                        ? 'bg-primary-50 text-primary-700'
                        : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900',
                    )}
                  >
                    <Icon size={16} strokeWidth={2} className="shrink-0" aria-hidden="true" />
                    <span className={cn('flex-1 truncate', collapsed && 'lg:hidden')}>
                      {item.label}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function SidebarContent({ collapsed = false, onNavigate, closeButton }) {
  const { role, profile } = useAuth();
  const logout = useSignOut();
  const navigate = useNavigate();

  return (
    <>
      <div className="flex h-16 shrink-0 items-center gap-3 px-4">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-600 text-white shadow-sm">
          <Clapperboard size={20} aria-hidden="true" />
        </div>
        <div className={cn('min-w-0', collapsed && 'lg:hidden')}>
          <p className="truncate text-sm font-bold tracking-tight text-neutral-900">AbsCinema</p>
          <p className="text-xs text-neutral-600">Cổng quản trị</p>
        </div>
        {closeButton}
      </div>

      <VisibleNavigation collapsed={collapsed} onNavigate={onNavigate} />

      <div className="shrink-0 border-t border-neutral-200 p-2">
        <div
          className={cn('flex items-center rounded-lg p-2', collapsed ? 'flex-col gap-2' : 'gap-3')}
        >
          <span className="relative flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-100 text-sm font-semibold text-primary-700">
            {role === 'admin' ? 'QT' : role === 'manager' ? 'QL' : 'NV'}
            <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-neutral-50 bg-success" />
          </span>
          <div className={cn('min-w-0', collapsed ? 'w-full' : 'flex-1')}>
            {!collapsed ? (
              <>
                <p className="truncate text-sm font-medium text-neutral-900">{ROLE_LABELS[role]}</p>
                <p className="truncate text-xs text-neutral-500" title={profile.email}>
                  {profile.email}
                </p>
              </>
            ) : null}
            <button
              type="button"
              title="Đăng xuất"
              aria-label="Đăng xuất"
              disabled={logout.isPending}
              onClick={() =>
                logout.mutate(undefined, {
                  onSuccess: () => void navigate('/', { replace: true }),
                })
              }
              className="mt-1 rounded px-1 py-0.5 text-xs text-primary-700 hover:bg-primary-50"
            >
              {collapsed ? 'Thoát' : 'Đăng xuất'}
            </button>
            {logout.isError && (
              <p role="alert" className="text-xs text-error">
                Không thể đăng xuất.
              </p>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

export function AdminLayout() {
  return (
    <HttpAdminGate>
      <AdminContent />
    </HttpAdminGate>
  );
}

function AdminContent() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const desktopToggle = useRef(null);
  const location = useLocation();
  const { roleLabel, roleDescription } = useAuth();
  const { title, group } = getRouteMeta(location.pathname);

  useEffect(() => {
    if (!mobileOpen) return;
    const desktop = window.matchMedia(desktopSidebarQuery);
    function closeOnDesktop() {
      if (desktop.matches) setMobileOpen(false);
    }
    desktop.addEventListener('change', closeOnDesktop);
    closeOnDesktop();
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, [mobileOpen]);

  return (
    <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
      <div className="min-h-screen bg-background text-foreground" inert={mobileOpen}>
        <a className="skip-link" href="#main-content">
          Bỏ qua điều hướng
        </a>
        <aside
          aria-label="Thanh điều hướng quản trị"
          className={cn(
            'fixed inset-y-0 left-0 z-50 hidden w-64 flex-col border-r border-neutral-200 bg-card transition-[width] duration-200 ease-in-out lg:flex',
            collapsed && 'lg:w-20',
          )}
        >
          <SidebarContent collapsed={collapsed} />
        </aside>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-neutral-900/40" />
          <Dialog.Content
            aria-modal="true"
            aria-describedby={undefined}
            className="fixed inset-y-0 left-0 z-50 flex w-64 max-w-full flex-col border-r border-neutral-200 bg-card"
            onCloseAutoFocus={(event) => {
              if (window.matchMedia(desktopSidebarQuery).matches) {
                event.preventDefault();
                desktopToggle.current?.focus();
              }
            }}
          >
            <Dialog.Title className="sr-only">Thanh điều hướng quản trị</Dialog.Title>
            <SidebarContent
              onNavigate={() => setMobileOpen(false)}
              closeButton={
                <Dialog.Close
                  aria-label="Đóng thanh điều hướng"
                  className="ml-auto grid size-11 place-items-center rounded-lg text-neutral-600 transition-colors hover:bg-neutral-100"
                >
                  <X size={20} aria-hidden="true" />
                </Dialog.Close>
              }
            />
          </Dialog.Content>
        </Dialog.Portal>

        <div
          className={cn(
            'flex min-h-screen flex-col transition-[padding] duration-200 ease-in-out',
            collapsed ? 'lg:pl-20' : 'lg:pl-64',
          )}
        >
          <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-border bg-card px-6">
            <Dialog.Trigger
              type="button"
              aria-label="Mở thanh điều hướng"
              className="grid size-11 shrink-0 place-items-center rounded-lg text-neutral-600 transition-colors hover:bg-neutral-100 lg:hidden"
            >
              <Menu size={20} aria-hidden="true" />
            </Dialog.Trigger>
            <button
              ref={desktopToggle}
              type="button"
              aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
              onClick={() => setCollapsed((value) => !value)}
              className="hidden size-10 shrink-0 place-items-center rounded-lg text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 lg:grid"
            >
              {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <LayoutDashboard size={16} className="shrink-0 text-neutral-400" aria-hidden="true" />
              <span className="hidden text-neutral-500 sm:inline">Quản trị</span>
              <span className="hidden text-neutral-300 sm:inline">/</span>
              <span className="hidden text-neutral-500 md:inline">{group}</span>
              <span className="hidden text-neutral-300 md:inline">/</span>
              <span className="truncate font-medium text-neutral-900">{title}</span>
            </div>
            <div className="ml-auto hidden items-center gap-2 text-xs text-neutral-500 lg:flex">
              <span className="rounded-full bg-primary-50 px-2 py-1 font-medium text-primary-700">
                {roleLabel}
              </span>
              <span className="hidden xl:inline">{roleDescription}</span>
            </div>
          </header>

          <main id="main-content" className="flex-1" tabIndex={-1}>
            <Outlet />
          </main>
        </div>
      </div>
    </Dialog.Root>
  );
}
