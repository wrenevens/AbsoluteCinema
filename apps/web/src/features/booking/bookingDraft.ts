import type { ComboQuantities } from './combos';

interface BookingDraft {
  seatIds: string[];
  quantities: ComboQuantities;
}

export type BookingDraftAction =
  | { type: 'seat/toggled'; seatId: string; maxSeats?: number }
  | { type: 'seats/cleared' }
  | { type: 'combo/adjusted'; comboId: string; difference: number }
  | { type: 'combo/quantitySet'; comboId: string; quantity: number };

export const initialBookingDraft: BookingDraft = { seatIds: [], quantities: {} };

export function bookingDraftReducer(draft: BookingDraft, action: BookingDraftAction): BookingDraft {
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
      const requested =
        action.type === 'combo/adjusted' ? previous + action.difference : action.quantity;
      const quantity = Math.min(20, Math.max(0, requested));
      if (quantity === previous) return draft;
      return { ...draft, quantities: { ...draft.quantities, [comboId]: quantity } };
    }
  }
}
