import { describe, expect, it } from 'vitest';
import {
  createAuditoriumBodySchema,
  listAuditoriumsQuerySchema,
  updateAuditoriumBodySchema,
} from '../src/modules/auditoriums/auditorium.schemas.js';
import {
  createCinemaBodySchema,
  listCinemasQuerySchema,
  updateCinemaBodySchema,
} from '../src/modules/cinemas/cinema.schemas.js';
import {
  comboQuerySchema,
  createComboSchema,
  updateComboSchema,
} from '../src/modules/combos/combo.schemas.js';
import {
  createGenreBodySchema,
  genreIdParamSchema,
  listGenresQuerySchema,
  updateGenreBodySchema,
} from '../src/modules/genres/genre.schemas.js';

describe('Auditoriums unit', () => {
  const room = { name: '  Room 1  ', width: 3, height: 2 };

  it('trims the room name when creating a room without a seat layout', () => {
    expect(createAuditoriumBodySchema.parse(room)).toEqual({ ...room, name: 'Room 1' });
  });

  it('accepts a couple seat ending at the right edge', () => {
    const seats = [{ rowNo: 2, colNo: 2, type: 'couple' }];
    expect(createAuditoriumBodySchema.parse({ ...room, seats }).seats).toEqual(seats);
  });

  it.each([
    [
      'regular seat beyond the last row',
      [{ rowNo: 3, colNo: 1, type: 'regular' }],
      0,
      'boundaries',
    ],
    ['couple seat past the right edge', [{ rowNo: 1, colNo: 3, type: 'couple' }], 0, 'boundaries'],
    [
      'seat overlapping the second half of a couple seat',
      [
        { rowNo: 1, colNo: 1, type: 'couple' },
        { rowNo: 1, colNo: 2, type: 'vip' },
      ],
      1,
      'overlaps',
    ],
  ] as const)('rejects a %s', (_label, seats, index, message) => {
    const result = createAuditoriumBodySchema.safeParse({ ...room, seats });
    expect(result.error?.issues).toEqual([
      expect.objectContaining({
        path: ['seats', index],
        message: expect.stringContaining(message),
      }),
    ]);
  });

  it('rejects nonpositive dimensions on creation', () => {
    expect(
      createAuditoriumBodySchema.safeParse({ ...room, width: 0 }).error?.issues[0]?.path,
    ).toEqual(['width']);
  });

  it('rejects fractional dimensions on update', () => {
    expect(updateAuditoriumBodySchema.safeParse({ height: 1.5 }).error?.issues[0]?.path).toEqual([
      'height',
    ]);
  });

  it('coerces query pagination and retains requested sorting', () => {
    expect(listAuditoriumsQuerySchema.parse({ page: '2', limit: '10', sortBy: 'name' })).toEqual({
      page: 2,
      limit: 10,
      sortBy: 'name',
      sortOrder: 'desc',
    });
  });
});

describe('Cinemas unit', () => {
  const cinema = { name: ' Central ', address: ' 10 Main St ', city: ' Hà Nội ' };

  it('normalizes required fields', () => {
    expect(createCinemaBodySchema.parse(cinema)).toEqual({
      name: 'Central',
      address: '10 Main St',
      city: 'Hà Nội',
    });
  });

  it.each([
    ['name', ' '],
    ['address', 'a'.repeat(256)],
    ['city', ''],
    ['phoneNumber', '1'.repeat(21)],
  ])('rejects invalid %s when creating a cinema', (field, value) => {
    expect(
      createCinemaBodySchema.safeParse({ ...cinema, [field]: value }).error?.issues[0]?.path,
    ).toEqual([field]);
  });

  it('allows removing the phone number in a partial update', () => {
    expect(updateCinemaBodySchema.parse({ phoneNumber: null })).toEqual({ phoneNumber: null });
  });

  it('rejects changing the ID through a cinema update', () => {
    expect(updateCinemaBodySchema.safeParse({ id: 'some-id' }).error?.issues[0]?.code).toBe(
      'unrecognized_keys',
    );
  });

  it('normalizes filters and coerces list pagination', () => {
    expect(
      listCinemasQuerySchema.parse({ city: ' Hà Nội ', page: '3', search: ' Central ' }),
    ).toEqual({
      city: 'Hà Nội',
      page: 3,
      search: 'Central',
      limit: 20,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
  });
});

describe('Combos unit', () => {
  const combo = { name: ' Popcorn ', price: 50000 };

  it('accepts a zero-price combo and trims its display fields', () => {
    expect(createComboSchema.parse({ ...combo, price: 0, description: ' Medium ' })).toEqual({
      name: 'Popcorn',
      price: 0,
      description: 'Medium',
    });
  });

  it.each([
    ['blank name', { name: ' ' }, 'name'],
    ['embedded NUL', { description: 'large\0popcorn' }, 'description'],
    ['negative price', { price: -1 }, 'price'],
    ['fractional price', { price: 10.5 }, 'price'],
    ['database integer overflow', { price: 2147483648 }, 'price'],
  ] as const)('rejects %s', (_label, fields, path) => {
    expect(createComboSchema.safeParse({ ...combo, ...fields }).error?.issues[0]?.path).toEqual([
      path,
    ]);
  });

  it('requires at least one field for a patch', () => {
    expect(updateComboSchema.safeParse({}).error?.issues[0]?.message).toBe(
      'Provide at least one field to update.',
    );
  });

  it('accepts explicitly clearing the combo image', () => {
    expect(updateComboSchema.parse({ imageUrl: null })).toEqual({ imageUrl: null });
  });

  it('defaults to sorting by name and coerces the page', () => {
    expect(comboQuerySchema.parse({ page: '2' })).toEqual({
      page: 2,
      limit: 20,
      sortBy: 'name',
      sortOrder: 'asc',
    });
  });
});

describe('Genres unit', () => {
  it('trims the name when creating a genre', () => {
    expect(createGenreBodySchema.parse({ name: '  Hành động ' })).toEqual({ name: 'Hành động' });
  });

  it.each([
    ['blank', ' '],
    ['too long', 'a'.repeat(51)],
  ])('rejects a %s genre name', (_label, name) => {
    expect(createGenreBodySchema.safeParse({ name }).error?.issues[0]?.path).toEqual(['name']);
  });

  it('requires a name when updating a genre', () => {
    expect(updateGenreBodySchema.safeParse({}).error?.issues[0]?.path).toEqual(['name']);
  });

  it('rejects undeclared update fields', () => {
    expect(
      updateGenreBodySchema.safeParse({ name: 'Action', id: 'abc' }).error?.issues[0]?.code,
    ).toBe('unrecognized_keys');
  });

  it('rejects a malformed genre ID', () => {
    expect(genreIdParamSchema.safeParse({ genreId: 'abc' }).error?.issues[0]?.path).toEqual([
      'genreId',
    ]);
  });

  it('trims the search query and coerces pagination', () => {
    expect(listGenresQuerySchema.parse({ page: '2', search: ' Action ' })).toEqual({
      page: 2,
      limit: 20,
      search: 'Action',
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
  });

  it('rejects a page size above the maximum', () => {
    expect(listGenresQuerySchema.safeParse({ limit: '101' }).error?.issues[0]?.path).toEqual([
      'limit',
    ]);
  });
});
