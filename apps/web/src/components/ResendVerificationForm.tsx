import { useState, type FormEvent } from 'react';
import { resendVerification, verificationRequestError } from '../features/auth/registration';

export function ResendVerificationForm({ initialEmail = '' }: { initialEmail?: string }) {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setSent(false);
    setError('');
    try {
      await resendVerification(String(form.get('email')));
      setSent(true);
    } catch (err) {
      setError(verificationRequestError(err) ?? 'Không thể gửi yêu cầu. Vui lòng thử lại.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)}>
      <label>
        Email
        <input
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={initialEmail}
          maxLength={254}
          required
          disabled={pending}
        />
      </label>
      <button className="cinema-control cinema-control--primary" type="submit" disabled={pending}>
        {pending ? 'Đang gửi…' : 'Gửi lại email xác thực'}
      </button>
      {error && <p role="alert">{error}</p>}
      <div role="status">
        {sent && <p>Nếu địa chỉ này có tài khoản chờ xác thực, bạn sẽ nhận được email mới.</p>}
      </div>
    </form>
  );
}
