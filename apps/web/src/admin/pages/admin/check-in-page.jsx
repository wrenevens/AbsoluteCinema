import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { request } from '@/admin/api/http-client';
import { cinemaShowtimes } from '@/admin/api/showtime-queries';
import { useAdminCatalog } from '@/admin/api/catalog-context';
import { useAuth } from '@/admin/app/auth-context';
import { Button } from '@/admin/components/ui/button';
import { Card } from '@/admin/components/ui/card';
import { Input, Select } from '@/admin/components/ui/input';
import { PageHeader } from '@/admin/components/ui/page-header';
import { formatDate, formatTime } from '@/admin/lib/format';
import { showtimeCollection } from '@/admin/lib/showtimes';
import { PageShell } from '@/admin/templates';
import { parseCheckInCode } from '../../../../../../services/shared/check-in-code.js';

export function CheckInPage() {
  const { branches, movies } = useAdminCatalog();
  const { branchId } = useAuth();
  const client = useQueryClient();
  const [cinema, setCinema] = useState(branchId ?? branches[0]?.id ?? '');
  const [showtime, setShowtime] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const query = useQuery({
    ...cinemaShowtimes(cinema),
    select: (rows) => rows.filter(({ status }) => ['on_sale', 'started'].includes(status)),
  });
  const checkIn = useMutation({
    mutationFn: ({ showtimeId, qrToken }) =>
      request(`${showtimeCollection(cinema)}/${showtimeId}/check-in`, {
        method: 'POST',
        body: JSON.stringify({ qrToken }),
      }),
    onSuccess: (_result, { showtimeId }) => {
      setCode('');
      return client.invalidateQueries({
        queryKey: ['admin', 'ticket-roster', 'attendees', cinema, showtimeId],
      });
    },
  });
  const rosterShowtime = checkIn.isSuccess ? checkIn.variables.showtimeId : showtime;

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
        actions={
          cinema && (
            <Button asChild variant="secondary">
              <Link
                to={`/admin/check-in/tickets?${new URLSearchParams({ cinema, ...(rosterShowtime ? { showtime: rosterShowtime } : {}) })}`}
              >
                Danh sách vé
              </Link>
            </Button>
          )
        }
      />
      <Card className="max-w-2xl gap-4 p-5">
        {cinema ? (
          <form className="grid gap-4" onSubmit={submit}>
            <label className="grid gap-2 text-sm font-medium">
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
            <label className="grid gap-2 text-sm font-medium">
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
                {query.data?.map((row) => (
                  <option key={row.id} value={row.id}>
                    {movies.find((movie) => movie.id === row.movieId)?.title ??
                      row.movieTitle ??
                      'Phim'}{' '}
                    · {formatDate(row.startsAt)} {formatTime(row.startsAt)}
                  </option>
                ))}
              </Select>
            </label>
            {query.isPending && <p role="status">Đang tải suất chiếu…</p>}
            {query.isError && (
              <p role="alert">
                Không tải được danh sách suất chiếu.{' '}
                <Button type="button" variant="secondary" onClick={() => query.refetch()}>
                  Thử lại
                </Button>
              </p>
            )}
            <label className="grid gap-2 text-sm font-medium">
              Nội dung QR
              <Input
                value={code}
                required
                maxLength={2048}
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
                className={
                  checkIn.data.alreadyCheckedIn
                    ? 'rounded-lg border border-warning bg-warning-bg p-3 text-sm text-foreground'
                    : 'rounded-lg border border-success bg-success-bg p-3 text-sm text-foreground'
                }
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
