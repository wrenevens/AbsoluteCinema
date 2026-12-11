import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { request } from '@/admin/api/http-client';
import { branches, showtimes } from '@/admin/api/dataset';
import { useAuth } from '@/admin/app/auth-context';
import { Button } from '@/admin/components/ui/button';
import { Card } from '@/admin/components/ui/card';
import { Input, Select } from '@/admin/components/ui/input';
import { PageHeader } from '@/admin/components/ui/page-header';
import { formatDate, formatTime } from '@/admin/lib/format';
import { PageShell } from '@/admin/templates';
import { parseCheckInCode } from '@/features/booking/checkInCode';

export function CoreCheckInPage() {
  const { branchId } = useAuth();
  const [cinema, setCinema] = useState(branchId ?? branches[0]?.id ?? '');
  const [showtime, setShowtime] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const slots = showtimes.filter(
    ({ branchId, status }) => branchId === cinema && ['on-sale', 'started'].includes(status),
  );
  const checkIn = useMutation({
    mutationFn: ({ showtimeId, qrToken }) =>
      request(`/cinemas/${cinema}/showtimes/${showtimeId}/check-in`, {
        method: 'POST',
        body: JSON.stringify({ qrToken }),
      }),
    onSuccess: () => setCode(''),
  });

  function resetResult() {
    setError('');
    checkIn.reset();
  }

  function submit(event) {
    event.preventDefault();
    if (checkIn.isPending) return;
    resetResult();
    const input = parseCheckInCode(code, showtime);
    if (!input) {
      setError('Hãy quét hoặc dán nội dung QR của vé. Nếu nhập mã 64 ký tự, hãy chọn suất chiếu.');
      return;
    }
    checkIn.mutate(input);
  }

  return (
    <PageShell>
      <PageHeader
        title="Soát vé"
        description="Quét mã bằng máy quét mã QR hoặc dán nội dung mã QR của vé."
      />
      <Card className="max-w-2xl gap-4 p-5">
        {cinema ? (
          <form className="grid gap-4" onSubmit={submit}>
            <label className="grid gap-2 text-sm">
              Cụm rạp
              <Select
                value={cinema}
                disabled={Boolean(branchId) || checkIn.isPending}
                onChange={(event) => {
                  setCinema(event.target.value);
                  setShowtime('');
                  resetResult();
                }}
              >
                {branches.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </Select>
            </label>
            <label className="grid gap-2 text-sm">
              Suất chiếu
              <Select
                value={showtime}
                disabled={checkIn.isPending}
                onChange={(event) => {
                  setShowtime(event.target.value);
                  resetResult();
                }}
              >
                <option value="">Tự nhận từ mã QR</option>
                {slots.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.movie} · {formatDate(row.start)} {formatTime(row.start)}
                  </option>
                ))}
              </Select>
            </label>
            <label className="grid gap-2 text-sm">
              Nội dung QR
              <Input
                value={code}
                required
                maxLength={200}
                autoComplete="off"
                disabled={checkIn.isPending}
                onChange={(event) => {
                  setCode(event.target.value);
                  resetResult();
                }}
              />
            </label>
            <Button type="submit" disabled={checkIn.isPending} className="w-fit">
              {checkIn.isPending ? 'Đang soát vé…' : 'Xác nhận soát vé'}
            </Button>
            {(error || checkIn.isError) && (
              <p role="alert" className="text-error">
                {error ||
                  ({
                    RESOURCE_NOT_FOUND: 'Không tìm thấy vé tại suất chiếu hoặc cụm rạp đã chọn.',
                    TICKET_NOT_ELIGIBLE: 'Vé này hoặc suất chiếu hiện không đủ điều kiện soát vé.',
                  }[checkIn.error.code] ??
                    checkIn.error.message)}
              </p>
            )}
            {checkIn.data && (
              <p
                role="status"
                className={checkIn.data.alreadyCheckedIn ? 'text-warning' : 'text-success'}
              >
                {checkIn.data.alreadyCheckedIn ? 'Vé đã được soát trước đó' : 'Soát vé thành công'}{' '}
                lúc {formatTime(checkIn.data.checkedInAt)} ngày{' '}
                {formatDate(checkIn.data.checkedInAt)}.
              </p>
            )}
          </form>
        ) : (
          <p>Chưa có cụm rạp.</p>
        )}
      </Card>
    </PageShell>
  );
}
