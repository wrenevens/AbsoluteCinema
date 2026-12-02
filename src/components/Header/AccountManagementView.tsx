import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { ProfileAvatar } from './ProfileAvatar';

export interface AccountContact {
  phone: string;
  email: string;
}

export function AccountManagementView({
  name,
  contact,
  onSave,
}: {
  name: string;
  contact: AccountContact;
  onSave: (contact: AccountContact) => void;
}) {
  const [draft, setDraft] = useState(contact);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const phoneRef = useRef<HTMLInputElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);

  useLayoutEffect(() => {
    if (editing) phoneRef.current?.focus();
    else if (restoreFocus.current) {
      editRef.current?.focus({ preventScroll: true });
      restoreFocus.current = false;
    }
  }, [editing]);

  function saveContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const updated = { phone: draft.phone.trim(), email: draft.email.trim() };
    setDraft(updated);
    onSave(updated);
    setSaved(true);
    setEditing(false);
  }

  return (
    <form className="avatar-account" onSubmit={saveContact}>
      <div className="avatar-account__identity">
        <ProfileAvatar size={58} />
        <p>{name}</p>
      </div>
      <label>
        SĐT
        <input
          ref={phoneRef}
          type="tel"
          autoComplete="tel"
          value={draft.phone}
          readOnly={!editing}
          required
          onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
        />
      </label>
      <label>
        Email
        <input
          type="email"
          autoComplete="email"
          value={draft.email}
          readOnly={!editing}
          required
          onChange={(event) => setDraft({ ...draft, email: event.target.value })}
        />
      </label>
      <label>
        Mật khẩu
        <input value="••••••••" readOnly />
      </label>
      {editing ? (
        <div className="avatar-account__actions">
          <button
            type="button"
            className="avatar-account__cancel"
            onClick={() => {
              setDraft(contact);
              setEditing(false);
            }}
          >
            Hủy
          </button>
          <button className="demo-primary" type="submit">
            Lưu thay đổi
          </button>
        </div>
      ) : (
        <button
          ref={editRef}
          className="demo-primary"
          type="button"
          onClick={() => {
            restoreFocus.current = true;
            setSaved(false);
            setEditing(true);
          }}
        >
          Chỉnh sửa
        </button>
      )}
      <p className="avatar-account__message" role="status">
        {saved && 'Đã lưu thông tin tài khoản demo.'}
      </p>
    </form>
  );
}
