import { useState, type FormEvent } from 'react';
import {
  accountPhoneHint,
  accountPhoneDigits,
  passwordIssue,
  registerAccount,
  verificationRequestError,
} from '../features/auth/registration';
import { ApiError } from '../services/apiClient';

type FieldError = { field: 'email' | 'password' | 'fullName' | 'phoneNumber'; message: string };

export function RegistrationForm({ onRegistered }: { onRegistered: (email: string) => void }) {
  const [pending, setPending] = useState(false);
  const [fieldError, setFieldError] = useState<FieldError>();
  const [formError, setFormError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    setFormError('');
    setFieldError(undefined);
    const element = event.currentTarget;
    const form = new FormData(element);
    const emailInput = element.querySelector<HTMLInputElement>('[name="email"]');
    const password = String(form.get('password'));
    const fullName = String(form.get('fullName')).trim();
    const phoneNumber = accountPhoneDigits(String(form.get('phoneNumber')));
    const passwordError = passwordIssue(password);
    let issue: FieldError | undefined;
    if (!emailInput?.validity.valid) {
      issue = { field: 'email', message: 'Nhập địa chỉ email hợp lệ.' };
    } else if (passwordError) {
      issue = { field: 'password', message: passwordError };
    } else if (!fullName) {
      issue = { field: 'fullName', message: 'Nhập họ và tên.' };
    } else if (!phoneNumber) {
      issue = { field: 'phoneNumber', message: accountPhoneHint };
    }
    if (issue) {
      setFieldError(issue);
      element.querySelector<HTMLInputElement>(`[name="${issue.field}"]`)?.focus();
      return;
    }

    setPending(true);
    try {
      const email = await registerAccount({
        email: String(form.get('email')),
        password,
        fullName,
        phoneNumber: phoneNumber ?? undefined,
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
    <form
      noValidate
      onSubmit={(event) => void submit(event)}
      onChange={(event) => {
        if (event.target instanceof HTMLInputElement && fieldError?.field === event.target.name) {
          setFieldError(undefined);
        }
      }}
    >
      <fieldset className="auth-form__fields" disabled={pending}>
        <label>
          <span id="register-email-label">Email</span>
          <input
            aria-labelledby="register-email-label"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            required
            aria-invalid={fieldError?.field === 'email' || undefined}
            aria-describedby={fieldError?.field === 'email' ? 'register-email-error' : undefined}
          />
          {fieldError?.field === 'email' && (
            <span className="auth-form__field-error" id="register-email-error" role="alert">
              {fieldError.message}
            </span>
          )}
        </label>
        <label>
          <span id="register-password-label">Mật khẩu</span>
          <input
            aria-labelledby="register-password-label"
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
          <span id="register-fullName-label">Họ và tên</span>
          <input
            aria-labelledby="register-fullName-label"
            name="fullName"
            autoComplete="name"
            maxLength={100}
            required
            aria-invalid={fieldError?.field === 'fullName' || undefined}
            aria-describedby={fieldError?.field === 'fullName' ? 'register-name-error' : undefined}
          />
          {fieldError?.field === 'fullName' && (
            <span className="auth-form__field-error" id="register-name-error" role="alert">
              {fieldError.message}
            </span>
          )}
        </label>
        <label>
          <span id="register-phoneNumber-label">Số điện thoại</span>
          <input
            aria-labelledby="register-phoneNumber-label"
            name="phoneNumber"
            type="tel"
            autoComplete="tel"
            required
            aria-invalid={fieldError?.field === 'phoneNumber' || undefined}
            aria-describedby={
              fieldError?.field === 'phoneNumber' ? 'register-phone-error' : undefined
            }
          />
          {fieldError?.field === 'phoneNumber' && (
            <span className="auth-form__field-error" id="register-phone-error" role="alert">
              {fieldError.message}
            </span>
          )}
        </label>
      </fieldset>
      {formError && <p role="alert">{formError}</p>}
      <button className="cinema-control cinema-control--primary" type="submit" disabled={pending}>
        {pending ? 'Đang đăng ký…' : 'Đăng ký'}
      </button>
    </form>
  );
}
