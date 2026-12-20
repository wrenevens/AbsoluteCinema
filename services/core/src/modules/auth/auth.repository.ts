import type { Knex } from 'knex';
import { enqueueAuthNotification } from '../notifications/outbox.js';
import type { UpdateProfileBody } from './auth.schemas.js';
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
  | { status: 'rotated'; account: AccountRecord; familyId: string }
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

export function createAuthRepository(db: Knex, notificationSecret?: string) {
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
      .where('expires_at', '>', trx.raw('clock_timestamp()'))
      .update({ used_at: trx.fn.now() })
      .returning<{ user_id: string }[]>(['user_id']);
    return row?.user_id ?? null;
  }

  // Always lock the account before touching its one-time tokens. This serializes
  // cleanup, verification, resend and re-registration for the same account.
  async function releaseExpired(
    trx: Knex.Transaction,
    email?: string,
    limit = 100,
  ): Promise<number> {
    const query = trx('auth.accounts')
      .whereNull('email_verified_at')
      .where('verification_expires_at', '<=', trx.raw('clock_timestamp()'))
      .select<{ user_id: string }[]>('user_id')
      .orderBy('verification_expires_at')
      .orderBy('user_id')
      .limit(limit)
      .forUpdate();
    if (email !== undefined) query.where({ email });
    else query.skipLocked();
    const expired = await query;
    if (!expired.length) return 0;
    // Existing ON DELETE CASCADE removes profile, account, role and auth tokens.
    // Any unexpected business-data FK blocks deletion rather than losing history.
    return trx('core.users')
      .whereIn(
        'id',
        expired.map((row) => row.user_id),
      )
      .del();
  }

  return {
    async cleanupExpiredRegistrations(limit = 100): Promise<number> {
      return db.transaction((trx) => releaseExpired(trx, undefined, limit));
    },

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
      verificationTokenHash: string;
      verificationLink?: string;
    }): Promise<{ id: string; createdAt: string }> {
      return db.transaction(async (trx) => {
        // Release even if the periodic cleanup has not run yet. UNIQUE(email)
        // still arbitrates concurrent registration attempts.
        await releaseExpired(trx, input.email, 1);
        const [user] = await trx('core.users')
          .insert({ created_at: trx.raw('clock_timestamp()') })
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
          verification_expires_at: trx.raw(
            "(SELECT created_at + interval '15 minutes' FROM core.users WHERE id = ?)",
            [user.id],
          ),
        });
        await trx('auth.one_time_tokens').insert({
          user_id: user.id,
          purpose: 'email_verification',
          token_hash: input.verificationTokenHash,
          expires_at: trx.raw(
            "(SELECT created_at + interval '15 minutes' FROM core.users WHERE id = ?)",
            [user.id],
          ),
        });
        await trx('auth.user_roles').insert({
          user_id: user.id,
          role: 'customer',
          cinema_id: null,
        });
        if (input.verificationLink) {
          if (!notificationSecret) throw Error('Notification encryption not configured');
          await enqueueAuthNotification(trx, {
            userId: user.id,
            to: input.email,
            type: 'email_verification',
            link: input.verificationLink,
            tokenHash: input.verificationTokenHash,
            secret: notificationSecret,
          });
        }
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

    async updateProfile(
      userId: string,
      { fullName, phoneNumber }: UpdateProfileBody,
    ): Promise<void> {
      const values = {
        ...(fullName !== undefined && { full_name: fullName }),
        ...(phoneNumber !== undefined && { phone_number: phoneNumber }),
      };
      await db('core.user_profiles')
        .insert({ user_id: userId, ...values })
        .onConflict('user_id')
        .merge(values);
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
        return { status: 'rotated', account, familyId: row.family_id };
      });
    },

    async isSessionActive(userId: string, familyId: string): Promise<boolean> {
      const row = await db('auth.refresh_tokens')
        .where({ user_id: userId, family_id: familyId })
        .whereNull('revoked_at')
        .whereNull('used_at')
        .where('expires_at', '>', db.fn.now())
        .first('id');
      return Boolean(row);
    },

    /** Logout: revoke the family of the presented token, if it exists. */
    async revokeFamilyByTokenHash(tokenHash: string): Promise<void> {
      const row = await db('auth.refresh_tokens')
        .select<{ family_id: string }>('family_id')
        .where({ token_hash: tokenHash })
        .first();
      if (row) await revokeFamily(db, row.family_id);
    },

    /** Replace a token without extending a pending registration's original deadline. */
    async replaceOneTimeToken(input: {
      userId: string;
      purpose: OneTimeTokenPurpose;
      tokenHash: string;
      expiresAt: Date;
      notification?: { to: string; link: string };
    }): Promise<boolean> {
      return db.transaction(async (trx) => {
        const account = await trx('auth.accounts')
          .where({ user_id: input.userId })
          .forUpdate()
          .first('email_verified_at', 'verification_expires_at', 'locked_at');
        if (!account || account.locked_at) return false;
        if (input.purpose === 'email_verification') {
          if (account.email_verified_at || !account.verification_expires_at) return false;
          const active = await trx('auth.accounts')
            .where({ user_id: input.userId })
            .where('verification_expires_at', '>', trx.raw('clock_timestamp()'))
            .first('user_id');
          if (!active) return false;
        } else if (!account.email_verified_at) {
          return false;
        }
        await trx('auth.one_time_tokens')
          .where({ user_id: input.userId, purpose: input.purpose })
          .whereNull('used_at')
          .update({ used_at: trx.fn.now() });
        await trx('auth.one_time_tokens').insert({
          user_id: input.userId,
          purpose: input.purpose,
          token_hash: input.tokenHash,
          expires_at:
            input.purpose === 'email_verification'
              ? trx.raw('(SELECT verification_expires_at FROM auth.accounts WHERE user_id = ?)', [
                  input.userId,
                ])
              : input.expiresAt,
        });
        if (input.notification) {
          if (!notificationSecret) throw Error('Notification encryption not configured');
          await enqueueAuthNotification(trx, {
            userId: input.userId,
            to: input.notification.to,
            type: input.purpose,
            link: input.notification.link,
            tokenHash: input.tokenHash,
            secret: notificationSecret,
          });
        }
        return true;
      });
    },

    async verifyEmail(tokenHash: string): Promise<boolean> {
      return db.transaction(async (trx) => {
        const token = await trx('auth.one_time_tokens')
          .where({ token_hash: tokenHash, purpose: 'email_verification' })
          .first('user_id');
        if (!token) return false;
        const account = await trx('auth.accounts')
          .where({ user_id: token.user_id })
          .forUpdate()
          .first('user_id');
        if (!account) return false;
        const active = await trx('auth.accounts')
          .where({ user_id: token.user_id })
          .whereNull('email_verified_at')
          .whereNull('locked_at')
          .where('verification_expires_at', '>', trx.raw('clock_timestamp()'))
          .first('user_id');
        if (!active) return false;
        const userId = await claimOneTimeToken(trx, tokenHash, 'email_verification');
        if (!userId) return false;
        await trx('auth.accounts')
          .where({ user_id: userId })
          .update({
            email_verified_at: trx.raw('clock_timestamp()'),
            verification_expires_at: null,
          });
        return true;
      });
    },

    /** Consume a reset token, set the new hash and revoke every session of the user. */
    async resetPassword(tokenHash: string, passwordHash: string): Promise<boolean> {
      return db.transaction(async (trx) => {
        const token = await trx('auth.one_time_tokens')
          .where({ token_hash: tokenHash, purpose: 'password_reset' })
          .first('user_id');
        if (!token) return false;
        const account = await trx('auth.accounts')
          .where({ user_id: token.user_id })
          .forUpdate()
          .first('email_verified_at', 'locked_at');
        if (!account?.email_verified_at || account.locked_at) return false;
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
