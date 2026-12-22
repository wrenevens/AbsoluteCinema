import { apiErrorMessage } from '@/lib/api-error';
import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { useFetcher } from 'react-router';
import { z } from 'zod';
import { request } from '@/admin/api/http-client';
import { useToast } from '@/admin/components/feedback/toast';
import { FormField } from '@/admin/components/forms/form-field';
import { Button } from '@/admin/components/ui/button';
import { Card } from '@/admin/components/ui/card';
import { Input } from '@/admin/components/ui/input';
import { Switch } from '@/admin/components/ui/switch';
import { applyFormErrors, localizeFieldIssues } from '@/admin/lib/form-errors';
import { DetailTemplate } from '@/admin/templates';
import { CoreData } from './core-data';

const endpoint = '/admin/booking-policy';
const queryKey = ['admin', 'booking-policy'];
const saveError = 'Không lưu được chính sách hủy vé.';

export function BookingPolicyPage() {
  return (
    <DetailTemplate title="Chính sách hủy vé">
      <Card className="max-w-2xl p-5">
        <BookingPolicyForm />
      </Card>
    </DetailTemplate>
  );
}

const wholeNumber = (max, message) =>
  z
    .number({ error: message })
    .int({ error: message })
    .min(0, { error: message })
    .max(max, { error: message });

const policyMessages = {
  paidCancellationEnabled: 'Chọn bật hoặc tắt hủy vé đã thanh toán.',
  cancellationCutoffMinutes: 'Nhập số nguyên từ 0 đến 10080 phút.',
  refundPercent: 'Nhập tỉ lệ hoàn tiền từ 0 đến 100 theo số nguyên.',
};

const policySchema = z.strictObject({
  paidCancellationEnabled: z.boolean({ error: policyMessages.paidCancellationEnabled }),
  cancellationCutoffMinutes: wholeNumber(10080, policyMessages.cancellationCutoffMinutes),
  refundPercent: wholeNumber(100, policyMessages.refundPercent),
});

export async function saveBookingPolicy({ request: submission }) {
  const result = policySchema.safeParse(await submission.json().catch(() => null));
  if (!result.success) {
    return {
      message: 'Kiểm tra lại các giá trị của chính sách hủy vé.',
      details: result.error.issues.map(({ path, message }) => ({ field: path.join('.'), message })),
    };
  }
  try {
    const policy = await request(endpoint, {
      method: 'PUT',
      body: JSON.stringify(result.data),
      signal: submission.signal,
    });
    return { policy };
  } catch (error) {
    return {
      message: apiErrorMessage(error, saveError),
      details: localizeFieldIssues(error?.details, policyMessages),
    };
  }
}

export function BookingPolicyForm() {
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => request(endpoint, { signal }),
  });
  return <CoreData query={query}>{(policy) => <BookingPolicyFields policy={policy} />}</CoreData>;
}

function BookingPolicyFields({ policy }) {
  const client = useQueryClient();
  const { push } = useToast();
  const { data, state, submit } = useFetcher();
  const {
    control,
    register,
    reset,
    setError,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: policy, resolver: zodResolver(policySchema) });
  const saving = isSubmitting || state !== 'idle';

  useEffect(() => {
    if (!data || state !== 'idle') return;
    if (data.policy) {
      client.setQueryData(queryKey, data.policy);
      reset(data.policy);
      push('Đã lưu chính sách hủy vé.', 'success');
    } else {
      applyFormErrors(setError, policySchema.shape, data.details, data.message);
    }
  }, [client, data, push, reset, setError, state]);

  return (
    <form
      className="grid gap-4 sm:col-span-2"
      noValidate
      onSubmit={handleSubmit((values) => {
        if (!saving) return submit(values, { method: 'put', encType: 'application/json' });
      })}
    >
      <Controller
        name="paidCancellationEnabled"
        control={control}
        render={({ field, fieldState }) => (
          <FormField
            label="Cho phép hủy vé đã thanh toán"
            htmlFor="booking-cancellation-enabled"
            error={fieldState.error?.message}
          >
            <Switch
              ref={field.ref}
              checked={field.value}
              disabled={saving}
              onBlur={field.onBlur}
              onCheckedChange={field.onChange}
            />
          </FormField>
        )}
      />
      <FormField
        label="Hủy trước giờ chiếu ít nhất (phút)"
        htmlFor="booking-cutoff"
        error={errors.cancellationCutoffMinutes?.message}
      >
        <Input
          type="number"
          required
          min={0}
          max={10080}
          step={1}
          disabled={saving}
          {...register('cancellationCutoffMinutes', { valueAsNumber: true })}
        />
      </FormField>
      <FormField
        label="Tỉ lệ hoàn tiền (%)"
        htmlFor="booking-refund"
        hint="Áp dụng trên tổng tiền đã thanh toán."
        error={errors.refundPercent?.message}
      >
        <Input
          type="number"
          required
          min={0}
          max={100}
          step={1}
          disabled={saving}
          {...register('refundPercent', { valueAsNumber: true })}
        />
      </FormField>
      {errors.root?.server && (
        <p role="alert" className="text-error">
          {errors.root.server.message}
        </p>
      )}
      <Button type="submit" disabled={saving} className="w-fit">
        {saving ? 'Đang lưu…' : 'Lưu chính sách hủy vé'}
      </Button>
    </form>
  );
}
