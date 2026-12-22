import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { customerBookingsApi, type BookingContactProof } from '../customer/api/bookings';
import { bookingCodePattern, bookingLookupNotFound } from '../features/booking/tickets';
import { ApiError, isResourceNotFound } from '../services/apiClient';
import { BookingTicketView } from './BookingTicketView';
import { CatalogStatus } from './CatalogStatus';
import { phonePattern } from '@/lib/phone';
import { TicketContactFields } from './TicketContactFields';

const proofSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(bookingCodePattern, 'Nhập mã đặt vé gồm 10 ký tự hợp lệ.'),
  contactEmail: z.string().trim().max(254, 'Email quá dài.').pipe(z.email('Nhập email hợp lệ.')),
  contactPhone: z
    .string()
    .trim()
    .regex(new RegExp(`^${phonePattern}$`), 'Nhập số điện thoại có từ 9 đến 15 chữ số.'),
});

type FieldErrors = Partial<Record<keyof BookingContactProof, string>>;

export function TicketLookupForm() {
  const client = useQueryClient();
  const formId = useId();
  const attemptNumber = useRef(0);
  const [attempt, setAttempt] = useState<{ number: number; proof: BookingContactProof }>();
  const [errors, setErrors] = useState<FieldErrors>({});
  const lookupKey = ['guest-booking-lookup', formId, attempt?.number] as const;
  const lookup = useQuery({
    queryKey: lookupKey,
    queryFn: attempt
      ? ({ signal }) => customerBookingsApi.lookup(attempt.proof, signal)
      : skipToken,
    refetchInterval: (query) => (query.state.data?.ticketStatus === 'valid' ? 30_000 : false),
    staleTime: 30_000,
    gcTime: 0,
    retry: false,
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lookup.isFetching) return;
    const form = event.currentTarget;
    const result = proofSchema.safeParse(Object.fromEntries(new FormData(form)));
    if (!result.success) {
      const fieldErrors = z.flattenError(result.error).fieldErrors;
      setErrors({
        code: fieldErrors.code?.[0],
        contactEmail: fieldErrors.contactEmail?.[0],
        contactPhone: fieldErrors.contactPhone?.[0],
      });
      setAttempt(undefined);
      const first = result.error.issues[0]?.path[0];
      if (typeof first === 'string') {
        const input = form.elements.namedItem(first);
        if (input instanceof HTMLInputElement) input.focus();
      }
      return;
    }

    setErrors({});
    setAttempt({ number: ++attemptNumber.current, proof: result.data });
  }

  async function cancel(proof: BookingContactProof) {
    const ticket = await customerBookingsApi.cancelByContact(proof);
    await client.cancelQueries({ queryKey: lookupKey, exact: true });
    client.setQueryData(lookupKey, ticket);
  }

  return (
    <>
      <form
        className="account-page__form ticket-lookup-form"
        noValidate
        onSubmit={submit}
        onChange={(event) => {
          const input = event.target;
          if (input instanceof HTMLInputElement && input.name in errors) {
            setErrors((current) => ({ ...current, [input.name]: undefined }));
          }
        }}
      >
        <label>
          <span id={`${formId}-code-label`}>Mã đặt vé</span>
          <input
            name="code"
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={10}
            placeholder="Nhập mã đặt vé gồm 10 ký tự"
            required
            aria-labelledby={`${formId}-code-label`}
            aria-invalid={errors.code ? true : undefined}
            aria-describedby={errors.code ? `${formId}-code-error` : undefined}
          />
          {errors.code && (
            <span className="auth-form__field-error" id={`${formId}-code-error`} role="alert">
              {errors.code}
            </span>
          )}
        </label>
        <TicketContactFields lookupErrors={errors} />
        <button
          className="cinema-control cinema-control--primary"
          type="submit"
          disabled={lookup.isFetching}
        >
          {lookup.isFetching ? 'Đang tra cứu…' : 'Tra cứu vé'}
        </button>
      </form>
      {attempt && lookup.isError && (
        <CatalogStatus
          message={
            isResourceNotFound(lookup.error)
              ? bookingLookupNotFound
              : lookup.error instanceof ApiError && lookup.error.status === 429
                ? 'Bạn đã tra cứu quá nhiều lần. Vui lòng thử lại sau.'
                : 'Không thể tra cứu vé. Vui lòng thử lại.'
          }
        />
      )}
      {attempt && lookup.isSuccess && (
        <BookingTicketView
          key={attempt.number}
          ticket={lookup.data}
          receivedAt={lookup.dataUpdatedAt}
          onCancel={() => cancel(attempt.proof)}
        />
      )}
    </>
  );
}
