import { useState, type FormEvent } from 'react';
import {
  accountPhoneHint,
  accountPhonePattern,
  nonBlankPattern,
  passwordIssue,
  registerAccount,
  verificationRequestError,
} from '../features/auth/registration';
import { ApiError } from '../services/apiClient';

type FieldError = { field: 'email' | 'password'; message: string };

export function RegistrationForm({ onRegistered }: { onRegistered: (email: string) => void }) {
  const [pending, setPending] = useState(false);
  const [fieldError, setFieldError] = useState<FieldError>();
  const [formError, setFormError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    setFormError('');
    setFieldError(undefined);
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password'));
    const issue = passwordIssue(password);
    if (issue) {
      setFieldError({ field: 'password', message: issue });
      event.currentTarget.querySelector<HTMLInputElement>('[name="password"]')?.focus();
      return;
    }

    setPending(true);
    try {
      const email = await registerAccount({
        email: String(form.get('email')),
        password,
        fullName: String(form.get('fullName')),
        phoneNumber: String(form.get('phoneNumber')),
      });
      onRegistered(email);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'DUPLICATE_RESOURCE') {
        setFieldError({ field: 'email', message: 'Email này đã được đăng ký.' });
      } else {
        setFormError(
          verificationRequestError(error) ?? 'Không thể đăng ký tài khoản. Vui lòng thử lại.',
        );
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)}>
      <fieldset className="auth-form__fields" disabled={pending}>
        <label>
          Email
          <input
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            required
            aria-invalid={fieldError?.field === 'email' || undefined}
            aria-describedby={fieldError?.field === 'email' ? 'register-email-error' : undefined}
            onChange={() => {
              if (fieldError?.field === 'email') setFieldError(undefined);
            }}
          />
          {fieldError?.field === 'email' && (
            <span className="auth-form__field-error" id="register-email-error" role="alert">
              {fieldError.message}
            </span>
          )}
        </label>
        <label>
          Mật khẩu
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            required
            maxLength={72}
            aria-invalid={fieldError?.field === 'password' || undefined}
            aria-describedby={
              fieldError?.field === 'password'
                ? 'register-password-hint register-password-error'
                : 'register-password-hint'
            }
            onChange={() => {
              if (fieldError?.field === 'password') setFieldError(undefined);
            }}
          />
          <span className="auth-form__hint" id="register-password-hint">
            Ít nhất 8 ký tự, có chữ cái và chữ số.
          </span>
          {fieldError?.field === 'password' && (
            <span className="auth-form__field-error" id="register-password-error" role="alert">
              {fieldError.message}
            </span>
          )}
        </label>
        <label>
          Họ và tên
          <input
            name="fullName"
            autoComplete="name"
            maxLength={100}
            pattern={nonBlankPattern}
            required
          />
        </label>
        <label>
          Số điện thoại
          <input
            name="phoneNumber"
            type="tel"
            autoComplete="tel"
            inputMode="numeric"
            pattern={accountPhonePattern}
            title={accountPhoneHint}
            required
          />
        </label>
      </fieldset>
      {formError && <p role="alert">{formError}</p>}
      <button className="cinema-control cinema-control--primary" type="submit" disabled={pending}>
        {pending ? 'Đang đăng ký…' : 'Đăng ký'}
      </button>
    </form>
  );
}
