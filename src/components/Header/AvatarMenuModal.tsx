import { useId, useLayoutEffect, useRef, useState } from 'react';
import { AccountManagementView, type AccountContact } from './AccountManagementView';
import { AvatarPanelHeader } from './AvatarPanelHeader';
import { ProfileAvatar } from './ProfileAvatar';
import { TicketHistoryView } from './TicketHistoryView';
import './avatar-menu.css';

const viewLabels = {
  menu: 'Menu tài khoản',
  account: 'Quản lý tài khoản',
  history: 'Lịch sử mua vé',
};

const demoProfile = {
  name: 'Shadcn',
  role: 'Customer',
  phone: '0900 000 000',
  email: 'shadcn@example.com',
};

export function AvatarMenuModal() {
  const dialogId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const menuItemRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [view, setView] = useState<keyof typeof viewLabels>('menu');
  const [contact, setContact] = useState<AccountContact>(demoProfile);
  const [showLogoutMessage, setShowLogoutMessage] = useState(false);
  const heading = view === 'account' ? 'Quản lý hồ sơ' : viewLabels[view];

  useLayoutEffect(() => {
    if (!isOpen) return;
    scrollRef.current?.scrollTo(0, 0);
    (view === 'menu' ? menuItemRef.current : headingRef.current)?.focus({ preventScroll: true });
  }, [isOpen, view]);

  function openMenu() {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    setIsOpen(true);
  }

  function resetMenu() {
    if (dialogRef.current?.open) return;
    setIsOpen(false);
    setView('menu');
    setShowLogoutMessage(false);
    triggerRef.current?.focus();
  }

  function closeMenu() {
    dialogRef.current?.close();
  }

  function showView(nextView: keyof typeof viewLabels) {
    setShowLogoutMessage(false);
    setView(nextView);
  }

  return (
    <>
      <button
        className="demo-header__avatar"
        type="button"
        ref={triggerRef}
        aria-label="Menu tài khoản"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={dialogId}
        onClick={openMenu}
      >
        <ProfileAvatar size={39} />
      </button>

      <dialog
        className="avatar-panel"
        id={dialogId}
        ref={dialogRef}
        data-view={view}
        aria-label={heading}
        onClose={resetMenu}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeMenu();
        }}
      >
        <div className="avatar-panel__surface">
          <AvatarPanelHeader name={demoProfile.name} role={demoProfile.role} onClose={closeMenu} />

          {view !== 'menu' && (
            <div className="avatar-panel__toolbar">
              <button
                type="button"
                className="avatar-panel__icon-button avatar-panel__back"
                aria-label="Quay lại menu tài khoản"
                onClick={() => showView('menu')}
              />
              <h2 ref={headingRef} tabIndex={-1}>
                {heading}
              </h2>
            </div>
          )}

          <div
            className="avatar-panel__scroll"
            ref={scrollRef}
            tabIndex={view === 'history' ? 0 : undefined}
            role={view === 'history' ? 'region' : undefined}
            aria-label={view === 'history' ? 'Nội dung lịch sử mua vé' : undefined}
          >
            <div className="avatar-panel__body">
              {view === 'menu' && (
                <div className="avatar-panel__menu" role="group" aria-label="Tùy chọn tài khoản">
                  <button type="button" ref={menuItemRef} onClick={() => showView('account')}>
                    {viewLabels.account}
                  </button>
                  <button type="button" onClick={() => showView('history')}>
                    {viewLabels.history}
                  </button>
                  <button type="button" onClick={() => setShowLogoutMessage(true)}>
                    Đăng xuất
                  </button>
                  <p className="avatar-panel__menu-message" role="status">
                    {showLogoutMessage && 'Bạn đang dùng tài khoản demo.'}
                  </p>
                </div>
              )}
              {view === 'account' && (
                <AccountManagementView
                  name={demoProfile.name}
                  contact={contact}
                  onSave={setContact}
                />
              )}
              {view === 'history' && <TicketHistoryView />}
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}
