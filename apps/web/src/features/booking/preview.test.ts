import { describe, expect, it } from 'vitest';
import {
  movieSeatsPath,
  previewCalendar,
  readPreviewShowtime,
  sampleMovie,
  selectedComboLines,
} from './preview';
import { seatLabel } from './venues';

describe('booking preview combo lines', () => {
  it('keeps quantities and subtotals separate for different combo codes', () => {
    const lines = selectedComboLines({ CB02: 1, CB01: 2 });

    expect(lines).toMatchObject([
      { id: 'CB01', unitPrice: 99_000, quantity: 2, subtotal: 198_000 },
      { id: 'CB02', unitPrice: 189_000, quantity: 1, subtotal: 189_000 },
    ]);
    expect(lines.reduce((total, { subtotal }) => total + subtotal, 0)).toBe(387_000);
  });

  it('omits any combo whose quantity returns to zero', () => {
    expect(selectedComboLines({ CB01: 0, CB02: 2 })).toMatchObject([
      { id: 'CB02', quantity: 2, subtotal: 378_000 },
    ]);
  });
});

describe('room previews', () => {
  it('keeps simultaneous showtimes for different rooms distinct on a direct link', () => {
    const cinema = {
      id: '00000000-0000-4000-8000-000000000010',
      name: 'Cinema Central',
      city: 'TP.HCM',
    };
    const rooms = [
      { id: '00000000-0000-4000-8000-000000000020', name: 'Room 1', cinemaId: cinema.id },
      { id: '00000000-0000-4000-8000-000000000021', name: 'Room 2', cinemaId: cinema.id },
    ];
    const [first, second] = previewCalendar(sampleMovie, [{ ...cinema, auditoriums: rooms }])[0]
      .cinemas[0].showtimes;
    expect(first.time).toBe(second.time);
    expect(first.id).not.toBe(second.id);
    expect(
      readPreviewShowtime(decodeURIComponent(movieSeatsPath(second.id).slice('/booking/'.length))),
    ).toEqual({
      movieId: sampleMovie.id,
      auditoriumId: rooms[1].id,
      date: second.date,
      time: second.time,
    });
    expect(readPreviewShowtime(second.id.replace(second.date, '2026-02-31'))).toBeUndefined();
    expect(readPreviewShowtime(rooms[1].id)).toBeUndefined();
  });

  it('labels API coordinates beyond row Z without changing the column', () => {
    expect(seatLabel(1, 12)).toBe('A12');
    expect(seatLabel(27, 3)).toBe('AA3');
    expect(seatLabel(100, 100)).toBe('CV100');
  });
});
