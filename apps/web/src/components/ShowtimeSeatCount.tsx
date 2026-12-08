import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { BookingShowtime } from '../features/booking/preview';
import { showtimeSeats } from '../features/booking/showtimes';
import { auditoriumSeatLayout } from '../features/booking/venues';

export function ShowtimeSeatCount({
  id,
  slot,
  preview,
}: {
  id: string;
  slot: BookingShowtime;
  preview: boolean;
}) {
  const count = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const { queryKey, queryFn } = preview
    ? auditoriumSeatLayout(slot.auditorium.id)
    : showtimeSeats(slot.id);
  const layout = useQuery({
    queryKey,
    queryFn,
    enabled: visible,
    staleTime: 30_000,
    retry: false,
    refetchInterval: false,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    if (!count.current) return;

    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      rootMargin: '160px',
    });
    observer.observe(count.current);
    return () => observer.disconnect();
  }, []);

  let label = layout.isError ? 'Chưa có số ghế' : 'Đang tải số ghế…';
  if (layout.data) {
    const { seats } = layout.data;
    const available = preview
      ? seats.length
      : seats.filter((seat) => 'status' in seat && seat.status === 'available').length;
    label = `Còn ${available}/${seats.length} ghế`;
  }

  return (
    <span className="showtime-option__seats" id={id} ref={count}>
      {label}
    </span>
  );
}
