import type { Knex } from 'knex';
import type { Role } from '../auth/auth.types.js';
import type { ListUsersQuery, UserDto } from './user.schemas.js';

type UserRow = {
  user_id: string;
  email: string;
  email_verified_at: Date | null;
  locked_at: Date | null;
  role: Role | null;
  cinema_id: string | null;
  full_name: string | null;
  created_at: Date | string;
};

function toDto(row: UserRow): UserDto {
  return {
    id: row.user_id,
    email: row.email,
    emailVerified: row.email_verified_at !== null,
    locked: row.locked_at !== null,
    role: row.role ?? 'customer',
    cinemaId: row.cinema_id ?? null,
    fullName: row.full_name ?? null,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

const COLUMNS = [
  'a.user_id',
  'a.email',
  'a.email_verified_at',
  'a.locked_at',
  'r.role',
  'r.cinema_id',
  'p.full_name',
  'u.created_at',
];

export function createUserRepository(db: Knex) {
  const base = (conn: Knex | Knex.Transaction = db) =>
    conn('auth.accounts as a')
      .join('core.users as u', 'u.id', 'a.user_id')
      .leftJoin('core.user_profiles as p', 'p.user_id', 'a.user_id')
      .leftJoin('auth.user_roles as r', 'r.user_id', 'a.user_id');

  async function findById(conn: Knex | Knex.Transaction, userId: string): Promise<UserDto | null> {
    const row = await base(conn).select<UserRow[]>(COLUMNS).where('a.user_id', userId).first();
    return row ? toDto(row) : null;
  }

  return {
    async list(query: ListUsersQuery): Promise<{ items: UserDto[]; totalItems: number }> {
      const q = base();
      if (query.search) {
        const term = `%${query.search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
        q.where((w) => w.whereILike('a.email', term).orWhereILike('p.full_name', term));
      }
      if (query.role) q.where('r.role', query.role);
      if (query.cinemaId) q.where('r.cinema_id', query.cinemaId);

      const countRow = await q.clone().count<{ count: string | number }[]>({ count: '*' }).first();
      const totalItems = Number(countRow?.count ?? 0);

      const sortColumn = query.sortBy === 'email' ? 'a.email' : 'u.created_at';
      const rows = await q
        .clone()
        .select<UserRow[]>(COLUMNS)
        .orderBy(sortColumn, query.sortOrder)
        .orderBy('a.user_id', 'asc')
        .limit(query.limit)
        .offset((query.page - 1) * query.limit);

      return { items: rows.map(toDto), totalItems };
    },

    findById: (userId: string) => findById(db, userId),

    /** Upsert auth.user_roles. Returns null when the account does not exist. */
    async setRole(userId: string, role: Role, cinemaId: string | null): Promise<UserDto | null> {
      return db.transaction(async (trx) => {
        const account = await trx('auth.accounts')
          .select('user_id')
          .where({ user_id: userId })
          .forUpdate()
          .first();
        if (!account) return null;
        await trx('auth.user_roles')
          .insert({ user_id: userId, role, cinema_id: cinemaId })
          .onConflict('user_id')
          .merge(['role', 'cinema_id']);
        return findById(trx, userId);
      });
    },

    /** Lock the account and revoke every refresh token (DBML note on locked_at). */
    async lock(userId: string): Promise<UserDto | null> {
      return db.transaction(async (trx) => {
        const updated = await trx('auth.accounts')
          .where({ user_id: userId })
          .update({ locked_at: trx.raw('coalesce(locked_at, now())') });
        if (updated === 0) return null;
        await trx('auth.refresh_tokens')
          .where({ user_id: userId })
          .whereNull('revoked_at')
          .update({ revoked_at: trx.fn.now() });
        return findById(trx, userId);
      });
    },

    async unlock(userId: string): Promise<UserDto | null> {
      const updated = await db('auth.accounts')
        .where({ user_id: userId })
        .update({ locked_at: null });
      if (updated === 0) return null;
      return findById(db, userId);
    },
  };
}

export type UserRepository = ReturnType<typeof createUserRepository>;
