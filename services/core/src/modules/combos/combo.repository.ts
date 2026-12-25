import type { Knex } from 'knex';
import type { ComboPatch, ComboQuery, NewCombo } from './combo.schemas.js';

type ComboRow = {
  id: string;
  name: string;
  price: number;
  description: string | null;
  image_url: string | null;
  created_at: Date;
};

const sortColumns = { name: 'c.name', price: 'c.price', createdAt: 'c.created_at' } as const;

function activeCombos(db: Knex) {
  return db<ComboRow>('core.combos as c').whereNull('c.archived_at');
}

function withDetails(query: ReturnType<typeof activeCombos>) {
  return query
    .leftJoin('core.combo_details as d', 'd.combo_id', 'c.id')
    .select('c.id', 'c.name', 'c.price', 'd.description', 'd.image_url', 'c.created_at');
}

function toDto(row: ComboRow) {
  return {
    id: row.id,
    name: row.name,
    price: row.price,
    description: row.description,
    imageUrl: row.image_url,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

async function find(db: Knex, id: string) {
  const row = await withDetails(activeCombos(db).where('c.id', id)).first();
  return row ? toDto(row) : null;
}

export function createComboRepository(db: Knex) {
  return {
    findById: (id: string) => find(db, id),

    async list(query: ComboQuery) {
      const base = activeCombos(db);
      if (query.search) {
        const escaped = query.search.replace(/[\\%_]/g, '\\$&');
        base.whereILike('c.name', `%${escaped}%`);
      }
      const count = await base.clone().count<{ count: string }[]>({ count: '*' }).first();
      const rows = await withDetails(base)
        .orderBy(sortColumns[query.sortBy], query.sortOrder)
        .orderBy('c.id')
        .limit(query.limit)
        .offset((query.page - 1) * query.limit);
      return { items: rows.map(toDto), totalItems: Number(count?.count ?? 0) };
    },
    async create(input: NewCombo) {
      return db.transaction(async (trx) => {
        const [{ id }] = await trx('core.combos')
          .insert({ name: input.name, price: input.price })
          .returning<{ id: string }[]>('id');
        const details = {
          description: input.description ?? null,
          image_url: input.imageUrl ?? null,
        };
        await trx('core.combo_details').insert({ combo_id: id, ...details });
        const combo = await find(trx, id);
        if (!combo) throw new Error('Inserted combo could not be read.');
        return combo;
      });
    },
    async update(id: string, input: ComboPatch) {
      return db.transaction(async (trx) => {
        const combo = await activeCombos(trx).where('c.id', id).forUpdate().first('c.id');
        if (!combo) return null;

        const main = {
          ...(input.name !== undefined && { name: input.name }),
          ...(input.price !== undefined && { price: input.price }),
        };
        if (Object.keys(main).length) await trx('core.combos').where({ id }).update(main);

        const details = {
          ...(input.description !== undefined && { description: input.description }),
          ...(input.imageUrl !== undefined && { image_url: input.imageUrl }),
        };
        if (Object.keys(details).length) {
          await trx('core.combo_details')
            .insert({ combo_id: id, ...details })
            .onConflict('combo_id')
            .merge(details);
        }
        return find(trx, id);
      });
    },
    async archive(id: string) {
      return (
        (await db('core.combos')
          .where({ id })
          .whereNull('archived_at')
          .update({ archived_at: db.fn.now() })) > 0
      );
    },
  };
}
export type ComboRepository = ReturnType<typeof createComboRepository>;
