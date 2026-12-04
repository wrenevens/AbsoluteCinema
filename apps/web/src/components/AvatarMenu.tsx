import { useQuery } from '@tanstack/react-query';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { profileQuery, useSignOut } from '../features/auth/session';
import { AccountActions } from './AccountActions';
import { AccountDetails } from './AccountDetails';
import { BookingUnavailable } from './BookingUnavailable';
import { CatalogStatus } from './CatalogStatus';
import { TicketLookupForm } from './TicketLookupForm';
import '../styles/avatar-menu.css';

type View = 'menu' | 'lookup' | 'account' | 'history';

const titles: Record<View, string> = {
  menu: 'Menu tài khoản',
  lookup: 'Tra cứu vé',
  account: 'Quản lý hồ sơ',
  history: 'Lịch sử mua vé',
};

export function AvatarMenu() {
  const dialogId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const firstItemRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>('menu');
  const profile = useQuery({ ...profileQuery, enabled: open });
  const logout = useSignOut();

  useLayoutEffect(() => {
    if (!open) return;
    scrollerRef.current?.scrollTo(0, 0);
    (view === 'menu' ? firstItemRef.current : headingRef.current)?.focus({ preventScroll: true });
  }, [open, view]);

  function close() {
    dialogRef.current?.close();
  }

  return (
    <>
      <button
        className="cinema-header__account"
        type="button"
        ref={triggerRef}
        aria-label={titles.menu}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={dialogId}
        onClick={() => {
          logout.reset();
          dialogRef.current?.showModal();
          setOpen(true);
        }}
      >
        <img className="profile-avatar" src="/avatar.png" width="39" height="39" alt="" />
      </button>
      <dialog
        className="avatar-panel"
        id={dialogId}
        ref={dialogRef}
        aria-label={titles[view]}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        onClose={() => {
          if (dialogRef.current?.open) return;
          setOpen(false);
          setView('menu');
          triggerRef.current?.focus();
        }}
      >
        <div className="avatar-panel__surface">
          <header className="avatar-panel__header">
            <button
              className="avatar-panel__icon-button avatar-panel__close"
              type="button"
              aria-label="Đóng cửa sổ tài khoản"
              onClick={close}
            />
            <div className="avatar-panel__identity">
              <div>
                <p className="avatar-panel__name">
                  {profile.data?.fullName || profile.data?.email || 'Khách'}
                </p>
                {profile.data && <p className="avatar-panel__role">Khách hàng</p>}
              </div>
              <img className="profile-avatar" src="/avatar.png" width="72" height="72" alt="" />
            </div>
          </header>

          {view !== 'menu' && (
            <div className="avatar-panel__toolbar">
              <button
                className="avatar-panel__icon-button avatar-panel__back"
                type="button"
                aria-label="Quay lại menu tài khoản"
                onClick={() => setView('menu')}
              />
              <h2 ref={headingRef} tabIndex={-1}>
                {titles[view]}
              </h2>
            </div>
          )}

          <div className="avatar-panel__scroll" ref={scrollerRef}>
            {view === 'menu' && (
              <div className="avatar-panel__menu">
                <button type="button" ref={firstItemRef} onClick={() => setView('lookup')}>
                  {titles.lookup}
                </button>
                {profile.data && (
                  <>
                    <button type="button" onClick={() => setView('account')}>
                      Quản lý tài khoản
                    </button>
                    <button type="button" onClick={() => setView('history')}>
                      {titles.history}
                    </button>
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
            {view === 'lookup' && <TicketLookupForm />}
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
            {view === 'history' && (
              <BookingUnavailable message="Lịch sử mua vé chưa khả dụng.">
                <button className="cinema-control" type="button" onClick={() => setView('lookup')}>
                  {titles.lookup}
                </button>
              </BookingUnavailable>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
