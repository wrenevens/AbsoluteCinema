import { apiErrorMessage } from '../lib/api-error';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { AuthPage } from '../components/AuthPage';
import { CatalogStatus } from '../components/CatalogStatus';
import { customerAuthApi } from '../customer/api/auth';
import { accountPhoneHint, accountPhoneDigits } from '../features/auth/registration';
import { profileQuery, withAccessToken } from '../features/auth/session';

export function EditProfilePage() {
  const [invalidField, setInvalidField] = useState<'fullName' | 'phoneNumber'>();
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
    const element = event.currentTarget;
    const form = new FormData(element);
    const fullName = String(form.get('fullName')).trim();
    const phoneNumber = accountPhoneDigits(String(form.get('phoneNumber')));
    const invalid = !fullName ? 'fullName' : phoneNumber === null ? 'phoneNumber' : undefined;
    setInvalidField(invalid);
    if (invalid) {
      element.querySelector<HTMLInputElement>(`[name="${invalid}"]`)?.focus();
      return;
    }
    save.mutate(
      { fullName, phoneNumber: phoneNumber || null },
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
        <form
          key={profile.data.id}
          onSubmit={submit}
          noValidate
          onChange={(event) => {
            if (event.target instanceof HTMLInputElement && invalidField === event.target.name) {
              setInvalidField(undefined);
            }
          }}
        >
          <label>
            <span id="profile-fullName-label">Họ và tên</span>
            <input
              aria-labelledby="profile-fullName-label"
              autoComplete="name"
              defaultValue={profile.data.fullName ?? ''}
              maxLength={100}
              name="fullName"
              disabled={save.isPending}
              required
              aria-invalid={invalidField === 'fullName' || undefined}
              aria-describedby={invalidField === 'fullName' ? 'profile-name-error' : undefined}
            />
            {invalidField === 'fullName' && (
              <span className="auth-form__field-error" id="profile-name-error" role="alert">
                Nhập họ và tên.
              </span>
            )}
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
            <span id="profile-phoneNumber-label">Số điện thoại</span>
            <input
              aria-labelledby="profile-phoneNumber-label"
              autoComplete="tel"
              defaultValue={profile.data.phoneNumber ?? ''}
              disabled={save.isPending}
              name="phoneNumber"
              type="tel"
              aria-invalid={invalidField === 'phoneNumber' || undefined}
              aria-describedby={invalidField === 'phoneNumber' ? 'profile-phone-error' : undefined}
            />
            {invalidField === 'phoneNumber' && (
              <span className="auth-form__field-error" id="profile-phone-error" role="alert">
                {accountPhoneHint}
              </span>
            )}
          </label>
          {save.isError && (
            <p role="alert">
              {apiErrorMessage(save.error, 'Không thể lưu hồ sơ. Vui lòng thử lại.')}
            </p>
          )}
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
