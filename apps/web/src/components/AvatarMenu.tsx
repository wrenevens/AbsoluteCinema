import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { profileQuery, useSignOut } from '../features/auth/session';
import { AccountActions } from './AccountActions';
import { AccountDetails } from './AccountDetails';
import { CatalogStatus } from './CatalogStatus';
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from './ui/dialog';
import '../styles/avatar-menu.css';

type View = 'menu' | 'account';

const titles: Record<View, string> = {
  menu: 'Menu tài khoản',
  account: 'Quản lý hồ sơ',
};

export function AvatarMenu() {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>('menu');
  const profile = useQuery({ ...profileQuery, enabled: open });
  const logout = useSignOut();

  useLayoutEffect(() => {
    if (!open) return;
    scrollerRef.current?.scrollTo(0, 0);
    (view === 'menu' ? closeButtonRef.current : headingRef.current)?.focus({ preventScroll: true });
  }, [open, view]);

  function close() {
    setOpen(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen: boolean) => {
        if (nextOpen) {
          logout.reset();
          setView('menu');
        }
        setOpen(nextOpen);
      }}
    >
      <DialogTrigger asChild>
        <button className="cinema-header__account" type="button" aria-label={titles.menu}>
          <img className="profile-avatar" src="/avatar.png" width="39" height="39" alt="" />
        </button>
      </DialogTrigger>
      <DialogContent
        className="avatar-panel"
        showCloseButton={false}
        aria-describedby={undefined}
        onOpenAutoFocus={(event: Event) => {
          event.preventDefault();
          closeButtonRef.current?.focus({ preventScroll: true });
        }}
      >
        {view === 'menu' && <DialogTitle className="sr-only">{titles.menu}</DialogTitle>}
        <div className="avatar-panel__surface">
          <header className="avatar-panel__header">
            <DialogClose asChild>
              <button
                ref={closeButtonRef}
                className="avatar-panel__icon-button"
                type="button"
                aria-label="Đóng cửa sổ tài khoản"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </DialogClose>
            <div className="avatar-panel__identity">
              <div>
                <p className="avatar-panel__name">
                  {profile.data?.fullName || profile.data?.email || 'Khách'}
                </p>
                {profile.data && <p className="avatar-panel__role">Khách hàng</p>}
              </div>
              <img className="profile-avatar" src="/avatar.png" width="48" height="48" alt="" />
            </div>
          </header>

          {view !== 'menu' && (
            <div className="avatar-panel__toolbar">
              <button
                className="avatar-panel__icon-button avatar-panel__back"
                type="button"
                aria-label="Quay lại menu tài khoản"
                onClick={() => setView('menu')}
              >
                <ChevronLeft size={20} aria-hidden="true" />
              </button>
              <DialogTitle ref={headingRef} tabIndex={-1}>
                {titles[view]}
              </DialogTitle>
            </div>
          )}

          <div className="avatar-panel__scroll" ref={scrollerRef}>
            {view === 'menu' && (
              <div className="avatar-panel__menu">
                {profile.isPending && <CatalogStatus message="Đang tải tài khoản…" />}
                {profile.data && (
                  <>
                    <button type="button" onClick={() => setView('account')}>
                      Quản lý tài khoản
                    </button>
                    <Link to="/account/bookings" onClick={close}>
                      Lịch sử mua vé
                    </Link>
                    <button
                      type="button"
                      disabled={logout.isPending}
                      onClick={() => logout.mutate(undefined, { onSuccess: close })}
                    >
                      {logout.isPending ? 'Đang đăng xuất…' : 'Đăng xuất'}
                    </button>
                  </>
                )}
                {!profile.data && !profile.isPending && (
                  <>
                    <Link to="/login" onClick={close}>
                      Đăng nhập
                    </Link>
                    <Link to="/register" onClick={close}>
                      Đăng ký
                    </Link>
                  </>
                )}
                {logout.isError && <p role="alert">Không thể đăng xuất. Vui lòng thử lại.</p>}
              </div>
            )}
            {view === 'account' && (
              <>
                {profile.isPending && <CatalogStatus message="Đang tải hồ sơ…" />}
                {profile.isError && (
                  <CatalogStatus
                    message="Không tải được hồ sơ."
                    retry={() => void profile.refetch()}
                  />
                )}
                {profile.data && (
                  <>
                    <AccountDetails profile={profile.data} />
                    <AccountActions onNavigate={close} />
                  </>
                )}
                {profile.data === null && (
                  <Link
                    className="cinema-control cinema-control--primary"
                    to="/login"
                    onClick={close}
                  >
                    Đăng nhập để xem hồ sơ
                  </Link>
                )}
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
