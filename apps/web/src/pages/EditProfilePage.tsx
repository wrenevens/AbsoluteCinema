import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { AuthPage } from '../components/AuthPage';
import { CatalogStatus } from '../components/CatalogStatus';
import { customerAuthApi } from '../customer/api/auth';
import {
  accountPhoneHint,
  accountPhonePattern,
  nonBlankPattern,
} from '../features/auth/registration';
import { profileQuery, withAccessToken } from '../features/auth/session';

export function EditProfilePage() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const profile = useQuery(profileQuery);
  const save = useMutation({
    mutationFn: (changes: { fullName: string; phoneNumber: string | null }) =>
      withAccessToken((token) => customerAuthApi.updateProfile(token, changes)),
    onSuccess: () => client.invalidateQueries({ queryKey: profileQuery.queryKey }),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const form = new FormData(event.currentTarget);
    save.mutate(
      {
        fullName: String(form.get('fullName')).trim(),
        phoneNumber: String(form.get('phoneNumber')).trim() || null,
      },
      { onSuccess: () => void navigate('/account', { replace: true }) },
    );
  }

  return (
    <AuthPage title="Chỉnh sửa hồ sơ" backTo="/account" backLabel="Hồ sơ">
      {profile.isPending && <CatalogStatus message="Đang tải hồ sơ…" />}
      {profile.isError && (
        <CatalogStatus message="Không tải được hồ sơ." retry={() => void profile.refetch()} />
      )}
      {profile.data === null && (
        <Link className="cinema-control" to="/login" state={{ returnTo: pathname }}>
          Đăng nhập để chỉnh sửa hồ sơ
        </Link>
      )}
      {profile.data && (
        <form key={profile.data.id} onSubmit={submit}>
          <label>
            Họ và tên
            <input
              autoComplete="name"
              defaultValue={profile.data.fullName ?? ''}
              maxLength={100}
              name="fullName"
              pattern={nonBlankPattern}
              disabled={save.isPending}
              required
            />
          </label>
          <label>
            Email đăng nhập
            <input
              className="auth-form__locked-field"
              type="email"
              value={profile.data.email}
              disabled
            />
          </label>
          <label>
            Số điện thoại
            <input
              autoComplete="tel"
              defaultValue={profile.data.phoneNumber ?? ''}
              disabled={save.isPending}
              inputMode="numeric"
              name="phoneNumber"
              pattern={accountPhonePattern}
              title={accountPhoneHint}
              type="tel"
            />
          </label>
          {save.isError && <p role="alert">Không thể lưu hồ sơ. Vui lòng thử lại.</p>}
          <div className="account-actions">
            <Link className="cinema-control" to="/account">
              Hủy
            </Link>
            <button
              className="cinema-control cinema-control--primary"
              type="submit"
              disabled={save.isPending}
            >
              {save.isPending ? 'Đang lưu…' : 'Lưu thay đổi'}
            </button>
          </div>
        </form>
      )}
    </AuthPage>
  );
}
