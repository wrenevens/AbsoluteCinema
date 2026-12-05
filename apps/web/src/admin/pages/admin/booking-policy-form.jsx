import { useEffect, useState } from 'react';
import { request } from '@/admin/api/http-client';
import { useToast } from '@/admin/components/feedback/toast';
import { FormField } from '@/admin/components/forms/form-field';
import { Button } from '@/admin/components/ui/button';
import { Input } from '@/admin/components/ui/input';
import { Switch } from '@/admin/components/ui/switch';

const endpoint = '/admin/booking-policy';

export function BookingPolicyForm() {
  const { push } = useToast();
  const [policy, setPolicy] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    request(endpoint, { signal: controller.signal })
      .then(setPolicy)
      .catch(() => {
        if (!controller.signal.aborted) setError('Không tải được chính sách đặt vé.');
      });
    return () => controller.abort();
  }, [attempt]);

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      setPolicy(
        await request(endpoint, {
          method: 'PUT',
          body: JSON.stringify({
            paidCancellationEnabled: policy.paidCancellationEnabled,
            cancellationCutoffMinutes: Number(policy.cancellationCutoffMinutes),
            refundPercent: Number(policy.refundPercent),
          }),
        }),
      );
      push('Đã lưu chính sách hủy vé.', 'success');
    } catch (err) {
      setError(err.message || 'Không lưu được chính sách hủy vé.');
    } finally {
      setSaving(false);
    }
  }

  if (!policy)
    return error ? (
      <div role="alert">
        {error}{' '}
        <Button
          onClick={() => {
            setError('');
            setAttempt((value) => value + 1);
          }}
        >
          Thử lại
        </Button>
      </div>
    ) : (
      <p role="status">Đang tải chính sách hủy vé…</p>
    );

  return (
    <form className="grid gap-4 sm:col-span-2" onSubmit={save}>
      <label className="flex items-center gap-3">
        <Switch
          checked={policy.paidCancellationEnabled}
          disabled={saving}
          onCheckedChange={(value) => setPolicy({ ...policy, paidCancellationEnabled: value })}
          label="Cho phép hủy vé đã thanh toán"
        />
        Cho phép hủy vé đã thanh toán
      </label>
      <FormField label="Hủy trước giờ chiếu ít nhất (phút)" htmlFor="booking-cutoff">
        <Input
          id="booking-cutoff"
          type="number"
          required
          min={0}
          max={10080}
          step={1}
          disabled={saving}
          value={policy.cancellationCutoffMinutes}
          onChange={(event) =>
            setPolicy({ ...policy, cancellationCutoffMinutes: event.target.value })
          }
        />
      </FormField>
      <FormField
        label="Tỉ lệ hoàn tiền (%)"
        htmlFor="booking-refund"
        hint="Áp dụng trên tổng tiền đã thanh toán."
      >
        <Input
          id="booking-refund"
          type="number"
          required
          min={0}
          max={100}
          step={1}
          disabled={saving}
          value={policy.refundPercent}
          onChange={(event) => setPolicy({ ...policy, refundPercent: event.target.value })}
        />
      </FormField>
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
      <Button type="submit" disabled={saving} className="w-fit">
        {saving ? 'Đang lưu…' : 'Lưu chính sách hủy vé'}
      </Button>
    </form>
  );
}
