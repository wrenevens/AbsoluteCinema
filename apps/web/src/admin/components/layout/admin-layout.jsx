import { adminApi } from '@/admin/api';
import { HttpAdminGate } from './http-admin-gate';
import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import {
  ChevronDown,
  ChevronsUpDown,
  Clapperboard,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import { useAuth } from '@/admin/app/auth-context';
import { useAdminDataVersion } from '@/admin/api/provider';
import { navigationGroups, getRouteMeta } from '@/admin/app/navigation';
import { ROLE_DESCRIPTIONS, ROLE_LABELS, ROLE_PERMISSIONS } from '@/admin/app/permissions';
import { cn } from '@/admin/lib/utils';

function VisibleNavigation({ collapsed }) {
  const { can } = useAuth();
  const location = useLocation();
  const [expanded, setExpanded] = useState('Bắp nước & Combo');

  const groups = navigationGroups
    .map((group) => ({
      ...group,
      items: group.items
        .filter((item) => can(item.permission))
        .map((item) => ({
          ...item,
          children: item.children?.filter((child) => can(child.permission)),
        })),
    }))
    .filter((group) => group.items.length > 0);

  const isItemActive = (item) => location.pathname.startsWith(item.to);

  return (
    <nav aria-label="Điều hướng quản trị" className="flex-1 overflow-y-auto px-2 pb-4">
      {groups.map((group) => (
        <div key={group.label} className="mb-6">
          {!collapsed ? (
            <p className="mb-2 flex h-8 items-center px-2 text-xs font-medium text-neutral-500">
              {group.label}
            </p>
          ) : (
            <div className="mx-auto mb-4 h-px w-8 bg-neutral-200" role="separator" />
          )}
          <ul className="space-y-1">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = isItemActive(item);
              const hasChildren = Boolean(item.children?.length);
              const isExpanded = hasChildren && expanded === item.label;

              return (
                <li key={item.label}>
                  <Link
                    to={item.to}
                    onClick={() => {
                      if (hasChildren) setExpanded(isExpanded ? '' : item.label);
                    }}
                    title={collapsed ? item.label : undefined}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'group flex h-8 items-center rounded-lg text-sm transition-colors duration-150',
                      collapsed ? 'justify-center px-0' : 'gap-3 px-2',
                      active
                        ? 'bg-primary-50 font-medium text-primary-700'
                        : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900',
                    )}
                  >
                    <Icon size={16} strokeWidth={2} className="shrink-0" aria-hidden="true" />
                    {!collapsed ? (
                      <>
                        <span className="flex-1 truncate">{item.label}</span>
                        {item.badge ? (
                          <span className="flex h-5 min-w-10 items-center justify-center rounded-full bg-neutral-800 px-1.5 text-[11px] font-medium text-white">
                            {item.badge}
                          </span>
                        ) : null}
                        {hasChildren ? (
                          <ChevronDown
                            size={14}
                            className={cn(
                              'shrink-0 transition-transform duration-150',
                              isExpanded && 'rotate-180',
                            )}
                            aria-hidden="true"
                          />
                        ) : null}
                      </>
                    ) : null}
                  </Link>

                  {hasChildren && isExpanded && !collapsed ? (
                    <ul className="ml-5 mt-1 space-y-1 border-l border-neutral-200 pl-4">
                      {item.children.map((child) => {
                        const childActive = location.pathname === child.to;
                        return (
                          <li key={child.label}>
                            <Link
                              to={child.to}
                              aria-current={childActive ? 'page' : undefined}
                              className={cn(
                                'flex h-7 items-center rounded-lg px-2 text-sm transition-colors duration-150',
                                childActive
                                  ? 'bg-primary-50 font-medium text-primary-700'
                                  : 'text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900',
                              )}
                            >
                              {child.label}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Sidebar({ collapsed, mobileOpen, onCloseMobile }) {
  const { role, setRole } = useAuth();

  return (
    <>
      {mobileOpen ? (
        <button
          type="button"
          aria-label="Đóng thanh điều hướng"
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-neutral-900/40 lg:hidden"
        />
      ) : null}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col border-r border-neutral-200 bg-neutral-50 transition-[width,transform] duration-200 ease-in-out',
          collapsed ? 'w-[72px]' : 'w-[249px]',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
        )}
      >
        <div className="flex h-[68px] shrink-0 items-center gap-3 px-4">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-600 text-white shadow-sm">
            <Clapperboard size={18} strokeWidth={2} aria-hidden="true" />
          </div>
          {!collapsed ? (
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-bold tracking-tight text-neutral-900">
                AbsCinema
              </p>
              <p className="text-xs text-neutral-500">Admin Portal</p>
            </div>
          ) : null}
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Đóng thanh điều hướng"
            className="ml-auto rounded-lg p-1 text-neutral-500 transition-colors duration-150 hover:bg-neutral-100 lg:hidden"
          >
            <X size={18} />
          </button>
        </div>

        <VisibleNavigation collapsed={collapsed} />

        <div className="shrink-0 border-t border-neutral-200 p-2">
          <div
            className={cn(
              'flex items-center rounded-lg p-2',
              collapsed ? 'flex-col gap-2' : 'gap-3',
            )}
          >
            <span className="relative flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-100 text-sm font-semibold text-primary-700">
              {role === 'admin' ? 'QT' : role === 'manager' ? 'QL' : 'NV'}
              <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-neutral-50 bg-success" />
            </span>
            <div className={cn('min-w-0', collapsed ? 'w-full' : 'flex-1')}>
              {!collapsed ? (
                <>
                  <p className="truncate text-sm font-medium text-neutral-900">
                    {ROLE_LABELS[role]}
                  </p>
                  <p className="truncate text-xs text-neutral-500">{ROLE_DESCRIPTIONS[role]}</p>
                </>
              ) : null}
              <label htmlFor="demo-role" className="sr-only">
                Đổi vai trò demo
              </label>
              <select
                disabled={adminApi.source === 'http'}
                id="demo-role"
                value={role}
                onChange={(event) => setRole(event.target.value)}
                className={cn(
                  'mt-1 h-8 w-full rounded-lg border border-neutral-200 bg-white px-2 text-xs text-neutral-600 transition-colors duration-150 hover:border-neutral-300',
                  collapsed && 'mt-0 text-center',
                )}
              >
                {Object.keys(ROLE_PERMISSIONS).map((key) => (
                  <option key={key} value={key}>
                    {ROLE_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
            {!collapsed ? (
              <ChevronsUpDown size={16} className="text-neutral-400" aria-hidden="true" />
            ) : null}
          </div>
        </div>
      </aside>
    </>
  );
}

export function AdminLayout() {
  return adminApi.source === 'http' ? (
    <HttpAdminGate>{(session) => <AdminContent session={session} />}</HttpAdminGate>
  ) : (
    <AdminContent />
  );
}

function AdminContent({ session }) {
  // Re-render route pages after the HTTP adapter hydrates the local dataset.
  const dataVersion = useAdminDataVersion();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const { roleLabel, roleDescription } = useAuth();
  const { title, group } = getRouteMeta(location.pathname);

  return (
    <div className="admin-theme min-h-screen bg-neutral-50 font-sans text-neutral-900">
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div
        className={cn(
          'flex min-h-screen flex-col transition-[padding] duration-200 ease-in-out',
          collapsed ? 'lg:pl-[72px]' : 'lg:pl-[249px]',
        )}
      >
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-neutral-200 bg-white px-4 lg:px-6">
          <button
            type="button"
            aria-label="Mở thanh điều hướng"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-1.5 text-neutral-500 transition-colors duration-150 hover:bg-neutral-100 lg:hidden"
          >
            <Menu size={20} />
          </button>
          <button
            type="button"
            aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            onClick={() => setCollapsed((value) => !value)}
            className="hidden rounded-lg p-1.5 text-neutral-500 transition-colors duration-150 hover:bg-neutral-100 hover:text-neutral-900 lg:inline-flex"
          >
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <LayoutDashboard size={16} className="shrink-0 text-neutral-400" aria-hidden="true" />
            <span className="hidden text-neutral-500 sm:inline">Quản trị</span>
            <span className="hidden text-neutral-300 sm:inline">/</span>
            <span className="hidden text-neutral-500 md:inline">{group}</span>
            <span className="hidden text-neutral-300 md:inline">/</span>
            <span className="truncate font-medium text-neutral-900">{title}</span>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-3">
            <div className="hidden items-center gap-2 text-xs text-neutral-500 lg:flex">
              <span className="rounded-full bg-primary-50 px-2 py-1 font-medium text-primary-700">
                {roleLabel}
              </span>
              <span className="hidden xl:inline">{roleDescription}</span>
            </div>
            {session && (
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-100 disabled:opacity-60"
                disabled={session.signingOut}
                onClick={session.logout}
              >
                <LogOut size={16} aria-hidden="true" />
                {session.signingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}
              </button>
            )}
          </div>
        </header>

        <main className="flex-1">
          {session?.error && (
            <p
              role="alert"
              className="mx-4 mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 lg:mx-6"
            >
              {session.error}
            </p>
          )}
          <Outlet key={dataVersion} />
        </main>
      </div>
    </div>
  );
}
