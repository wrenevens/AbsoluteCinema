import { apiErrorMessage } from '@/lib/api-error';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { request } from '@/admin/api/http-client';
import { cinemaShowtimes } from '@/admin/api/showtime-queries';
import { useAdminCatalog } from '@/admin/api/catalog-context';
import { useAuth } from '@/admin/app/auth-context';
import { Button } from '@/admin/components/ui/button';
import { Card } from '@/admin/components/ui/card';
import { Input, Select } from '@/admin/components/ui/input';
import { PageHeader } from '@/admin/components/ui/page-header';
import { formatDate, formatTime } from '@/admin/lib/format';
import { readQrImage } from '@/admin/lib/read-qr-image';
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
  const [readingImage, setReadingImage] = useState(false);
  const scanning = useRef(false);
  const picker = useRef(null);
  const query = useQuery({
    ...cinemaShowtimes(cinema),
    select: (rows) => rows.filter(({ status }) => ['on_sale', 'started'].includes(status)),
  });
  const checkIn = useMutation({
    mutationFn: ({ cinemaId, showtimeId, qrToken }) =>
      request(`${showtimeCollection(cinemaId)}/${showtimeId}/check-in`, {
        method: 'POST',
        body: JSON.stringify({ qrToken }),
      }),
    onSuccess: (_result, { cinemaId, showtimeId }) => {
      setCode('');
      return client.invalidateQueries({
        queryKey: ['admin', 'ticket-roster', 'attendees', cinemaId, showtimeId],
      });
    },
  });
  const { mutateAsync, reset } = checkIn;
  const busy = readingImage || checkIn.isPending;
  const rosterShowtime = checkIn.isSuccess ? checkIn.variables.showtimeId : showtime;

  function resetResult() {
    setError('');
    reset();
  }

  const scan = useCallback(
    async (value) => {
      if (!cinema || scanning.current) return;
      scanning.current = true;
      setError('');
      reset();
      try {
        let text = value;
        if (typeof value !== 'string') {
          setReadingImage(true);
          try {
            text = await readQrImage(value);
          } catch {
            setError('Không mở được ảnh. Hãy thử ảnh PNG hoặc JPEG.');
            return;
          } finally {
            setReadingImage(false);
          }
          if (!text) {
            setError('Không tìm thấy mã QR trong ảnh. Hãy dán hoặc chọn ảnh rõ mã QR.');
            return;
          }
        }
        const input = parseCheckInCode(text, showtime);
        if (!input) {
          setError('Hãy dùng mã QR trên vé. Nếu nhập mã 64 ký tự, hãy chọn suất chiếu.');
          return;
        }
        await mutateAsync({ ...input, cinemaId: cinema }).catch(() => {
          // The page displays the API error from the mutation.
        });
      } finally {
        scanning.current = false;
      }
    },
    [cinema, showtime, mutateAsync, reset],
  );

  useEffect(() => {
    function pasteImage(event) {
      const data = event.clipboardData;
      const image =
        Array.from(data?.files ?? []).find((file) => file.type.startsWith('image/')) ??
        Array.from(data?.items ?? [])
          .find((item) => item.kind === 'file' && item.type.startsWith('image/'))
          ?.getAsFile();
      if (!image || !cinema) return;
      event.preventDefault();
      void scan(image);
    }
    window.addEventListener('paste', pasteImage);
    return () => window.removeEventListener('paste', pasteImage);
  }, [cinema, scan]);

  function submit(event) {
    event.preventDefault();
    void scan(code);
  }

  return (
    <PageShell>
      <PageHeader
        title="Soát vé"
        description="Dán ảnh mã QR, chọn ảnh từ máy hoặc dùng máy quét vé."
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
                disabled={Boolean(branchId) || busy}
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
                disabled={busy}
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
            <div className="grid gap-2 rounded-lg border border-dashed p-4">
              <p className="text-sm">
                Sao chép ảnh mã QR của vé rồi nhấn <kbd>Ctrl+V</kbd> trên trang này để soát vé.
              </p>
              <input
                ref={picker}
                type="file"
                accept="image/*"
                aria-label="Ảnh mã QR"
                hidden
                disabled={busy}
                onChange={(event) => {
                  const [image] = event.target.files ?? [];
                  event.target.value = '';
                  if (image) void scan(image);
                }}
              />
              <Button
                type="button"
                variant="secondary"
                className="w-fit"
                disabled={busy}
                onClick={() => picker.current?.click()}
              >
                Chọn ảnh QR
              </Button>
              {readingImage && <p role="status">Đang đọc ảnh QR…</p>}
            </div>
            <label className="grid gap-2 text-sm font-medium">
              Nội dung QR
              <Input
                value={code}
                required
                maxLength={2048}
                autoComplete="off"
                disabled={busy}
                onChange={(event) => {
                  setCode(event.target.value);
                  resetResult();
                }}
              />
            </label>
            <Button type="submit" disabled={busy} className="w-fit">
              {checkIn.isPending ? 'Đang soát vé…' : 'Xác nhận soát vé'}
            </Button>
            {(error || checkIn.isError) && (
              <p role="alert" className="text-error">
                {error ||
                  ({
                    RESOURCE_NOT_FOUND: 'Không tìm thấy vé tại suất chiếu hoặc cụm rạp đã chọn.',
                    TICKET_NOT_ELIGIBLE: 'Vé này hoặc suất chiếu hiện không đủ điều kiện soát vé.',
                  }[checkIn.error?.code] ??
                    apiErrorMessage(checkIn.error, 'Không thể soát vé. Vui lòng thử lại.'))}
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
