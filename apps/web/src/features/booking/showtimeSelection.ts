import { useSearchParams } from 'react-router-dom';

export type ShowtimeVenueFilter = 'city' | 'cinema' | 'format';

type ShowtimeSelectionAction =
  | { type: 'range/cleared' }
  | { type: 'showtime/chosen'; date: string; time?: string; showtime?: string }
  | {
      type: 'venue/filtered';
      date: string;
      field: ShowtimeVenueFilter;
      value: string;
      cinemaCity?: string;
    };

function setOptional(params: URLSearchParams, key: string, value?: string) {
  if (value) params.set(key, value);
  else params.delete(key);
}

export function updateShowtimeSelection(params: URLSearchParams, action: ShowtimeSelectionAction) {
  const next = new URLSearchParams(params);

  switch (action.type) {
    case 'range/cleared':
      for (const field of ['dates', 'times', 'date', 'time', 'showtime']) next.delete(field);
      break;
    case 'showtime/chosen':
      next.set('date', action.date);
      setOptional(next, 'time', action.time);
      setOptional(next, 'showtime', action.showtime);
      break;
    case 'venue/filtered': {
      const { date, field, value, cinemaCity } = action;
      next.set('date', date);
      next.delete('time');
      next.delete('showtime');
      if (field === 'city' && value && cinemaCity !== value) next.delete('cinema');
      setOptional(next, field, value);
      break;
    }
  }

  return next;
}

export function useShowtimeSelection() {
  const [params, setParams] = useSearchParams();

  function dispatch(action: ShowtimeSelectionAction) {
    setParams((current) => updateShowtimeSelection(current, action), {
      replace: true,
      preventScrollReset: true,
    });
  }

  return { params, dispatch };
}
