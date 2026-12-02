import type { Knex } from 'knex';
import type { Role } from './auth.types.js';

export type OneTimeTokenPurpose = 'email_verification' | 'password_reset';

export type AccountRecord = {
  userId: string;
  email: string;
  passwordHash: string;
  emailVerified: boolean;
  locked: boolean;
  role: Role;
  cinemaId: string | null;
};

export type ProfileRecord = {
  id: string;
  email: string;
  emailVerified: boolean;
  role: Role;
  cinemaId: string | null;
  fullName: string | null;
  phoneNumber: string | null;
  dateOfBirth: string | null;
  createdAt: string;
};

export type NewRefreshToken = {
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
};

export type RotateResult =
  | { status: 'rotated'; account: AccountRecord }
  | { status: 'invalid' }
  | { status: 'reused' }
  | { status: 'locked' };

type AccountRow = {
  user_id: string;
  email: string;
  password_hash: string;
  email_verified_at: Date | null;
  locked_at: Date | null;
  role: Role | null;
  cinema_id: string | null;
};

function toAccount(row: AccountRow): AccountRecord {
  return {
    userId: row.user_id,
    email: row.email,
    passwordHash: row.password_hash,
    emailVerified: row.email_verified_at !== null,
    locked: row.locked_at !== null,
    // A missing role row must never grant more than the least-privileged role.
    role: row.role ?? 'customer',
    cinemaId: row.cinema_id ?? null,
  };
}

function toDateOnly(value: Date | string | null): string | null {
  if (value === null) return null;
  if (typeof value === 'string') return value.slice(0, 10);
  const y = value.getFullYear();
  const m = String(value.getMonth() + 1).padStart(2, '0');
  const d = String(value.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createAuthRepository(db: Knex) {
  const accountQuery = (conn: Knex | Knex.Transaction) =>
    conn('auth.accounts as a')
      .leftJoin('auth.user_roles as r', 'r.user_id', 'a.user_id')
      .select<AccountRow[]>(
        'a.user_id',
        'a.email',
        'a.password_hash',
        'a.email_verified_at',
        'a.locked_at',
        'r.role',
        'r.cinema_id',
      );

  async function revokeFamily(conn: Knex | Knex.Transaction, familyId: string): Promise<void> {
    await conn('auth.refresh_tokens')
      .where({ family_id: familyId })
      .whereNull('revoked_at')
      .update({ revoked_at: conn.fn.now() });
  }

  async function revokeAllForUser(conn: Knex | Knex.Transaction, userId: string): Promise<void> {
    await conn('auth.refresh_tokens')
      .where({ user_id: userId })
      .whereNull('revoked_at')
      .update({ revoked_at: conn.fn.now() });
  }

  /** Atomically claim an unused, unexpired one-time token. Returns its user id. */
  async function claimOneTimeToken(
    trx: Knex.Transaction,
    tokenHash: string,
    purpose: OneTimeTokenPurpose,
  ): Promise<string | null> {
    const [row] = await trx('auth.one_time_tokens')
      .where({ token_hash: tokenHash, purpose })
      .whereNull('used_at')
      .where('expires_at', '>', trx.fn.now())
      .update({ used_at: trx.fn.now() })
      .returning<{ user_id: string }[]>(['user_id']);
    return row?.user_id ?? null;
  }

  return {
    async findAccountByEmail(email: string): Promise<AccountRecord | null> {
      const row = await accountQuery(db).where('a.email', email).first();
      return row ? toAccount(row) : null;
    },

    async findAccountById(userId: string): Promise<AccountRecord | null> {
      const row = await accountQuery(db).where('a.user_id', userId).first();
      return row ? toAccount(row) : null;
    },

    /** users + user_profiles + accounts + user_roles(customer) in one transaction. */
    async createCustomer(input: {
      email: string;
      passwordHash: string;
      fullName: string | null;
      phoneNumber: string | null;
    }): Promise<{ id: string; createdAt: string }> {
      return db.transaction(async (trx) => {
        const [user] = await trx('core.users')
          .insert({})
          .returning<{ id: string; created_at: Date }[]>(['id', 'created_at']);
        await trx('core.user_profiles').insert({
          user_id: user.id,
          full_name: input.fullName,
          phone_number: input.phoneNumber,
        });
        await trx('auth.accounts').insert({
          user_id: user.id,
          email: input.email,
          password_hash: input.passwordHash,
        });
        await trx('auth.user_roles').insert({
          user_id: user.id,
          role: 'customer',
          cinema_id: null,
        });
        return { id: user.id, createdAt: new Date(user.created_at).toISOString() };
      });
    },

    async getProfile(userId: string): Promise<ProfileRecord | null> {
      const row = await db('auth.accounts as a')
        .join('core.users as u', 'u.id', 'a.user_id')
        .leftJoin('core.user_profiles as p', 'p.user_id', 'a.user_id')
        .leftJoin('auth.user_roles as r', 'r.user_id', 'a.user_id')
        .select(
          'a.user_id',
          'a.email',
          'a.email_verified_at',
          'r.role',
          'r.cinema_id',
          'p.full_name',
          'p.phone_number',
          'p.date_of_birth',
          'u.created_at',
        )
        .where('a.user_id', userId)
        .first();
      if (!row) return null;
      return {
        id: row.user_id,
        email: row.email,
        emailVerified: row.email_verified_at !== null,
        role: row.role ?? 'customer',
        cinemaId: row.cinema_id ?? null,
        fullName: row.full_name ?? null,
        phoneNumber: row.phone_number ?? null,
        dateOfBirth: toDateOnly(row.date_of_birth ?? null),
        createdAt: new Date(row.created_at).toISOString(),
      };
    },

    async insertRefreshToken(token: NewRefreshToken): Promise<void> {
      await db('auth.refresh_tokens').insert({
        user_id: token.userId,
        family_id: token.familyId,
        token_hash: token.tokenHash,
        expires_at: token.expiresAt,
      });
    },

    /**
     * Rotate a refresh token (core.dbml note on auth.refresh_tokens).
     * The presented row is locked; a token that was already used or revoked is
     * treated as reuse and its whole family is revoked. The revocation is
     * committed even though the caller receives an error.
     */
    async rotateRefreshToken(
      presentedHash: string,
      next: { tokenHash: string; expiresAt: Date },
    ): Promise<RotateResult> {
      return db.transaction(async (trx): Promise<RotateResult> => {
        const row = await trx('auth.refresh_tokens')
          .select<{
            id: string;
            user_id: string;
            family_id: string;
            used_at: Date | null;
            revoked_at: Date | null;
            active: boolean;
          }>(
            'id',
            'user_id',
            'family_id',
            'used_at',
            'revoked_at',
            trx.raw('expires_at > now() as active'),
          )
          .where({ token_hash: presentedHash })
          .forUpdate()
          .first();

        if (!row) return { status: 'invalid' };
        if (row.used_at !== null || row.revoked_at !== null) {
          await revokeFamily(trx, row.family_id);
          return { status: 'reused' };
        }
        if (!row.active) {
          await revokeFamily(trx, row.family_id);
          return { status: 'invalid' };
        }

        const accountRow = await accountQuery(trx).where('a.user_id', row.user_id).first();
        if (!accountRow) return { status: 'invalid' };
        const account = toAccount(accountRow);
        if (account.locked) {
          await revokeFamily(trx, row.family_id);
          return { status: 'locked' };
        }

        await trx('auth.refresh_tokens').where({ id: row.id }).update({ used_at: trx.fn.now() });
        await trx('auth.refresh_tokens').insert({
          user_id: row.user_id,
          family_id: row.family_id,
          token_hash: next.tokenHash,
          expires_at: next.expiresAt,
        });
        return { status: 'rotated', account };
      });
    },

    /** Logout: revoke the family of the presented token, if it exists. */
    async revokeFamilyByTokenHash(tokenHash: string): Promise<void> {
      const row = await db('auth.refresh_tokens')
        .select<{ family_id: string }>('family_id')
        .where({ token_hash: tokenHash })
        .first();
      if (row) await revokeFamily(db, row.family_id);
    },

    /** Store a new one-time token and invalidate older unused ones of the same purpose. */
    async replaceOneTimeToken(input: {
      userId: string;
      purpose: OneTimeTokenPurpose;
      tokenHash: string;
      expiresAt: Date;
    }): Promise<void> {
      await db.transaction(async (trx) => {
        await trx('auth.one_time_tokens')
          .where({ user_id: input.userId, purpose: input.purpose })
          .whereNull('used_at')
          .update({ used_at: trx.fn.now() });
        await trx('auth.one_time_tokens').insert({
          user_id: input.userId,
          purpose: input.purpose,
          token_hash: input.tokenHash,
          expires_at: input.expiresAt,
        });
      });
    },

    async verifyEmail(tokenHash: string): Promise<boolean> {
      return db.transaction(async (trx) => {
        const userId = await claimOneTimeToken(trx, tokenHash, 'email_verification');
        if (!userId) return false;
        await trx('auth.accounts')
          .where({ user_id: userId })
          .whereNull('email_verified_at')
          .update({ email_verified_at: trx.fn.now() });
        return true;
      });
    },

    /** Consume a reset token, set the new hash and revoke every session of the user. */
    async resetPassword(tokenHash: string, passwordHash: string): Promise<boolean> {
      return db.transaction(async (trx) => {
        const userId = await claimOneTimeToken(trx, tokenHash, 'password_reset');
        if (!userId) return false;
        await trx('auth.accounts')
          .where({ user_id: userId })
          .update({ password_hash: passwordHash });
        await trx('auth.one_time_tokens')
          .where({ user_id: userId, purpose: 'password_reset' })
          .whereNull('used_at')
          .update({ used_at: trx.fn.now() });
        await revokeAllForUser(trx, userId);
        return true;
      });
    },

    /** Change password and revoke every session of the user. */
    async changePassword(userId: string, passwordHash: string): Promise<void> {
      await db.transaction(async (trx) => {
        await trx('auth.accounts')
          .where({ user_id: userId })
          .update({ password_hash: passwordHash });
        await revokeAllForUser(trx, userId);
      });
    },
  };
}

export type AuthRepository = ReturnType<typeof createAuthRepository>;
