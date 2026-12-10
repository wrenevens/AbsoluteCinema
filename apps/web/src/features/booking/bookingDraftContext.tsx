import {
  createContext,
  useContext,
  useReducer,
  type Dispatch,
  type PropsWithChildren,
} from 'react';
import { bookingDraftReducer, initialBookingDraft, type BookingDraftAction } from './bookingDraft';

const BookingDraftContext = createContext<{
  draft: typeof initialBookingDraft;
  dispatch: Dispatch<BookingDraftAction>;
} | null>(null);

export function BookingDraftProvider({ children }: PropsWithChildren) {
  const [draft, dispatch] = useReducer(bookingDraftReducer, initialBookingDraft);

  return <BookingDraftContext value={{ draft, dispatch }}>{children}</BookingDraftContext>;
}

export function useBookingDraft() {
  const context = useContext(BookingDraftContext);
  if (!context) throw new Error('useBookingDraft requires a BookingDraftProvider');
  return context;
}
