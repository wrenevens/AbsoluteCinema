import { useId, useState } from 'react';

export const phonePattern = String.raw`\+?[0-9](?:[ .\-]?[0-9]){8,14}`;

export function TicketContactFields({
  email = '',
  phone = '',
  lookupErrors,
}: {
  email?: string;
  phone?: string;
  lookupErrors?: { contactEmail?: string; contactPhone?: string };
}) {
  const id = useId();
  const [emailDraft, setEmailDraft] = useState<string>();
  const [phoneDraft, setPhoneDraft] = useState<string>();

  return (
    <div className="ticket-contact-fields">
      <label>
        <span id={`${id}-email-label`}>{lookupErrors ? 'Email' : 'Email nhận vé'}</span>
        <input
          name="contactEmail"
          type="email"
          autoComplete="email"
          placeholder={lookupErrors ? 'Nhập email đã dùng khi đặt vé' : undefined}
          aria-labelledby={`${id}-email-label`}
          aria-invalid={lookupErrors?.contactEmail ? true : undefined}
          aria-describedby={lookupErrors?.contactEmail ? `${id}-email-error` : undefined}
          maxLength={254}
          value={emailDraft ?? email}
          onChange={(event) => setEmailDraft(event.target.value)}
          required
        />
        {lookupErrors?.contactEmail && (
          <span className="auth-form__field-error" id={`${id}-email-error`} role="alert">
            {lookupErrors.contactEmail}
          </span>
        )}
      </label>
      <label>
        <span id={`${id}-phone-label`}>Số điện thoại</span>
        <input
          name="contactPhone"
          type="tel"
          autoComplete="tel"
          placeholder={lookupErrors ? 'Nhập số điện thoại đã dùng khi đặt vé' : undefined}
          aria-labelledby={`${id}-phone-label`}
          aria-invalid={lookupErrors?.contactPhone ? true : undefined}
          aria-describedby={lookupErrors?.contactPhone ? `${id}-phone-error` : undefined}
          maxLength={30}
          pattern={phonePattern}
          title="Nhập số điện thoại có từ 9 đến 15 chữ số."
          value={phoneDraft ?? phone}
          onChange={(event) => setPhoneDraft(event.target.value)}
          required
        />
        {lookupErrors?.contactPhone && (
          <span className="auth-form__field-error" id={`${id}-phone-error`} role="alert">
            {lookupErrors.contactPhone}
          </span>
        )}
      </label>
    </div>
  );
}
