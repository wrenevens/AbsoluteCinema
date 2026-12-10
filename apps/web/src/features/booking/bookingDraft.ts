import { useState, useSyncExternalStore } from 'react';
import type { ComboQuantities } from './combos';

interface BookingDraft {
  seatIds: string[];
  quantities: ComboQuantities;
}

type BookingDraftAction =
  | { type: 'seat/toggled'; seatId: string; maxSeats?: number }
  | { type: 'seats/cleared' }
  | { type: 'combo/adjusted'; comboId: string; difference: number }
  | { type: 'combo/quantitySet'; comboId: string; quantity: number };

function updateDraft(draft: BookingDraft, action: BookingDraftAction): BookingDraft {
  switch (action.type) {
    case 'seat/toggled': {
      const { seatId, maxSeats = Infinity } = action;
      const { seatIds } = draft;
      if (seatIds.includes(seatId)) {
        return { ...draft, seatIds: seatIds.filter((id) => id !== seatId) };
      }
      return seatIds.length < maxSeats ? { ...draft, seatIds: [...seatIds, seatId] } : draft;
    }
    case 'seats/cleared':
      return draft.seatIds.length ? { ...draft, seatIds: [] } : draft;
    case 'combo/adjusted':
    case 'combo/quantitySet': {
      const { comboId } = action;
      const previous = draft.quantities[comboId] ?? 0;
      const quantity = Math.max(
        0,
        action.type === 'combo/adjusted' ? previous + action.difference : action.quantity,
      );
      if (quantity === previous) return draft;
      return { ...draft, quantities: { ...draft.quantities, [comboId]: quantity } };
    }
  }
}

export function createBookingDraftStore() {
  let draft: BookingDraft = { seatIds: [], quantities: {} };
  const listeners = new Set<() => void>();

  return {
    getSnapshot: () => draft,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispatch(action: BookingDraftAction) {
      const next = updateDraft(draft, action);
      if (next === draft) return;
      draft = next;
      listeners.forEach((listener) => listener());
    },
  };
}

export function useBookingDraft() {
  const [store] = useState(createBookingDraftStore);
  const draft = useSyncExternalStore(store.subscribe, store.getSnapshot);
  return { draft, dispatch: store.dispatch };
}
