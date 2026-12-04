import type { PropsWithChildren } from 'react';

export function BookingUnavailable({ message, children }: PropsWithChildren<{ message: string }>) {
  return (
    <div className="booking-unavailable">
      <p role="status">{message}</p>
      {children && <div className="booking-unavailable__actions">{children}</div>}
    </div>
  );
}
