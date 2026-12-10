import { MutationObserver, QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { customerShowtimesApi, type ShowtimeLayout } from '../../customer/api/showtimes';
import { bookingDraftReducer, initialBookingDraft } from './bookingDraft';
import { seatHoldMutation } from './seatHold';
import { updateShowtimeSelection } from './showtimeSelection';
import { showtimeSeats } from './showtimes';

afterEach(() => vi.restoreAllMocks());

describe('booking draft', () => {
  it('toggles seats without changing the initial draft and respects the seat limit', () => {
    const selected = bookingDraftReducer(initialBookingDraft, {
      type: 'seat/toggled',
      seatId: 'A1',
      maxSeats: 1,
    });

    expect(selected.seatIds).toEqual(['A1']);
    expect(initialBookingDraft.seatIds).toEqual([]);
    expect(bookingDraftReducer(selected, { type: 'seat/toggled', seatId: 'A2', maxSeats: 1 })).toBe(
      selected,
    );
    expect(bookingDraftReducer(selected, { type: 'seat/toggled', seatId: 'A1' }).seatIds).toEqual(
      [],
    );
  });

  it('updates combo quantities without changing the previous draft or going below zero', () => {
    const withCombo = bookingDraftReducer(initialBookingDraft, {
      type: 'combo/adjusted',
      comboId: 'CB01',
      difference: 2,
    });
    const removed = bookingDraftReducer(withCombo, {
      type: 'combo/adjusted',
      comboId: 'CB01',
      difference: -4,
    });

    expect(initialBookingDraft.quantities).toEqual({});
    expect(withCombo.quantities).toEqual({ CB01: 2 });
    expect(removed.quantities).toEqual({ CB01: 0 });
  });

  it('keeps checkout combos when clearing seats for another showtime', () => {
    const selected = bookingDraftReducer(initialBookingDraft, {
      type: 'seat/toggled',
      seatId: 'A1',
    });
    const checkout = bookingDraftReducer(selected, {
      type: 'combo/quantitySet',
      comboId: 'CB01',
      quantity: 3,
    });

    expect(bookingDraftReducer(checkout, { type: 'seats/cleared' })).toEqual({
      seatIds: [],
      quantities: { CB01: 3 },
    });
  });
});

describe('showtime selection', () => {
  it('clears an incompatible cinema and slot while keeping unrelated URL state', () => {
    const params = new URLSearchParams('preview=1&city=HCM&cinema=a&time=10:00&showtime=slot');
    const filtered = updateShowtimeSelection(params, {
      type: 'venue/filtered',
      date: '2026-12-11',
      field: 'city',
      value: 'Hà Nội',
      cinemaCity: 'HCM',
    });

    expect(Object.fromEntries(filtered)).toEqual({
      preview: '1',
      city: 'Hà Nội',
      date: '2026-12-11',
    });
    expect(params.get('showtime')).toBe('slot');
    expect(
      updateShowtimeSelection(filtered, {
        type: 'showtime/chosen',
        date: '2026-12-11',
        showtime: 'new-slot',
      }).get('showtime'),
    ).toBe('new-slot');
  });
});

describe('live seat holds', () => {
  const showtimeId = 'showtime-1';
  const { queryKey } = showtimeSeats(showtimeId);
  const layout: ShowtimeLayout = {
    id: showtimeId,
    movieId: 'movie-1',
    movieTitle: 'Movie',
    startsAt: '2026-12-11T10:00:00Z',
    endsAt: '2026-12-11T12:00:00Z',
    format: '2D',
    status: 'on_sale',
    canSelect: true,
    cinemaId: 'cinema-1',
    cinemaName: 'Cinema',
    city: null,
    auditoriumId: 'room-1',
    auditoriumName: 'Room 1',
    width: 2,
    height: 1,
    seats: [
      {
        id: 'A1',
        rowNo: 1,
        colNo: 1,
        type: 'regular',
        price: 90_000,
        status: 'selected',
        heldUntil: null,
      },
      {
        id: 'A2',
        rowNo: 1,
        colNo: 2,
        type: 'regular',
        price: 90_000,
        status: 'available',
        heldUntil: null,
      },
    ],
  };

  it('publishes the confirmed layout even if a poll starts during the write', async () => {
    const client = new QueryClient();
    client.setQueryData(queryKey, layout);
    const fresh: ShowtimeLayout = {
      ...layout,
      seats: layout.seats.map((seat) => ({ ...seat, status: 'selected' })),
    };
    let poll: Promise<unknown> | undefined;
    let finishPoll: ((layout: ShowtimeLayout) => void) | undefined;
    const setHold = vi.spyOn(customerShowtimesApi, 'setHold').mockImplementation(async () => {
      poll = client
        .fetchQuery({
          queryKey,
          queryFn: () =>
            new Promise<ShowtimeLayout>((resolve) => {
              finishPoll = resolve;
            }),
        })
        .catch((error: unknown) => error);
      return fresh;
    });
    const hold = new MutationObserver(client, seatHoldMutation(client, showtimeId));

    await hold.mutate({ type: 'hold/seatToggled', seatId: 'A2' });
    expect(finishPoll).toBeTypeOf('function');
    finishPoll?.(layout);
    await poll;

    expect(setHold).toHaveBeenCalledWith(showtimeId, ['A1', 'A2']);
    expect(client.getQueryData(queryKey)).toEqual(fresh);
  });

  it('invalidates the existing layout when Core rejects a release', async () => {
    const client = new QueryClient();
    client.setQueryData(queryKey, layout);
    const error = new Error('hold was not released');
    const setHold = vi.spyOn(customerShowtimesApi, 'setHold').mockRejectedValue(error);
    const hold = new MutationObserver(client, seatHoldMutation(client, showtimeId));

    await expect(hold.mutate({ type: 'hold/cleared' })).rejects.toBe(error);
    expect(setHold).toHaveBeenCalledWith(showtimeId, []);
    expect(client.getQueryState(queryKey)).toMatchObject({ isInvalidated: true, data: layout });
  });
});
