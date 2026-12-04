import { useState } from 'react';

const phonePattern = String.raw`\+?[0-9](?:[ .\-]?[0-9]){8,14}`;

export function TicketContactFields({
  email = '',
  phone = '',
}: {
  email?: string;
  phone?: string;
}) {
  const [emailDraft, setEmailDraft] = useState<string>();
  const [phoneDraft, setPhoneDraft] = useState<string>();

  return (
    <div className="ticket-contact-fields">
      <label>
        Email nhận vé
        <input
          name="contactEmail"
          type="email"
          autoComplete="email"
          maxLength={254}
          value={emailDraft ?? email}
          onChange={(event) => setEmailDraft(event.target.value)}
          required
        />
      </label>
      <label>
        Số điện thoại
        <input
          name="contactPhone"
          type="tel"
          autoComplete="tel"
          maxLength={30}
          pattern={phonePattern}
          title="Nhập số điện thoại có từ 9 đến 15 chữ số."
          value={phoneDraft ?? phone}
          onChange={(event) => setPhoneDraft(event.target.value)}
          required
        />
      </label>
    </div>
  );
}
