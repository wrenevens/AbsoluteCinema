import { queryOptions, type QueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { buildCheckInCode } from '../../../../../services/shared/check-in-code.js';
import {
  formatTicketQr,
  type TicketQrDetails,
} from '../../../../../services/shared/ticket-format.js';
import { customerBookingsApi, type BookingTicket } from '../../customer/api/bookings';
import type { CorePage } from '../../customer/api/core';
import { withAccessToken } from '../auth/session';
import { paymentResultPath } from './paymentResult';

export const bookingCodePattern = /^[0-9A-HJKMNP-TV-Z]{10}$/;
export const bookingLookupNotFound = 'Không tìm thấy vé hoặc thông tin tra cứu không chính xác.';
export const ticketQueryKey = ['customer-bookings'] as const;
export const paymentLabels = {
  pending: 'Đang chờ thanh toán',
  reconciling: 'Đang đối soát thanh toán',
  paid: 'Đã thanh toán',
  unconfirmed: 'Chưa xác nhận thanh toán',
};
export const ticketLabels = {
  pending: 'Chưa phát hành vé',
  valid: 'Vé còn hiệu lực',
  expired: 'Vé đã hết hiệu lực',
  cancelled: 'Đã hủy vé',
};

export const bookingDetail = (owner: string, id: string) =>
  queryOptions({
    queryKey: [...ticketQueryKey, owner, 'detail', id],
    queryFn: ({ signal }) => withAccessToken((token) => customerBookingsApi.get(token, id, signal)),
    retry: false,
  });

export const bookingHistory = (owner: string, page: number) =>
  queryOptions({
    queryKey: [...ticketQueryKey, owner, 'history', page],
    queryFn: ({ signal }) =>
      withAccessToken((token) => customerBookingsApi.list(token, page, signal)),
    retry: false,
  });

export function ticketPath(id: string) {
  return `${paymentResultPath}?${new URLSearchParams({ bookingId: id })}`;
}

export async function recordCancellation(client: QueryClient, ticket: BookingTicket) {
  await client.cancelQueries({ queryKey: ticketQueryKey });
  for (const [key, value] of client.getQueriesData<BookingTicket | CorePage<BookingTicket>>({
    queryKey: ticketQueryKey,
  })) {
    if (!value) continue;
    if ('data' in value) {
      if (!value.data.some(({ id }) => id === ticket.id)) continue;
      client.setQueryData(
        key,
        {
          ...value,
          data: value.data.map((item) => (item.id === ticket.id ? ticket : item)),
        },
        { updatedAt: client.getQueryState(key)?.dataUpdatedAt },
      );
    } else if (value.id === ticket.id) {
      client.setQueryData(key, ticket);
    }
  }
  await client.invalidateQueries({ queryKey: ticketQueryKey });
}

export function ticketQrText(
  ticket: TicketQrDetails & Pick<BookingTicket, 'showtimeId' | 'qrToken'>,
) {
  const { showtimeId, qrToken } = ticket;
  const credential = showtimeId && qrToken ? buildCheckInCode(showtimeId, qrToken) : undefined;
  return formatTicketQr(ticket, credential);
}

export function ticketStatusAt(
  ticket: Pick<BookingTicket, 'ticketStatus' | 'endsAt'>,
  serverTime: number,
): BookingTicket['ticketStatus'] {
  if (ticket.ticketStatus === 'valid' && serverTime >= Date.parse(ticket.endsAt)) return 'expired';
  return ticket.ticketStatus;
}

export function useTicketDeadline(
  deadline: number | undefined,
  receivedAt: number,
  serverTime: string,
) {
  const at = deadline === undefined ? Infinity : receivedAt + deadline - Date.parse(serverTime);
  const [elapsedAt, setElapsedAt] = useState<number>();

  useEffect(() => {
    if (!Number.isFinite(at)) return;
    let timer: number;
    function check() {
      window.clearTimeout(timer);
      const remaining = at - Date.now();
      if (remaining <= 0) setElapsedAt(at);
      else timer = window.setTimeout(check, Math.min(remaining, 2_000_000_000));
    }
    check();
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [at]);

  return elapsedAt === at || Date.now() >= at;
}
