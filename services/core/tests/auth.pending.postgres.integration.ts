import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { config } from '../src/config.js';
import { db } from '../src/db.js';
import { createAuthRepository } from '../src/modules/auth/auth.repository.js';
import { generateOpaqueToken, hashToken } from '../src/modules/auth/auth.crypto.js';

// Explicit local-only smoke test. The outer transaction rolls back all fixtures.
const rollback = new Error('Roll back pending registration fixtures');
try {
  assert(
    config.env === 'development' && ['127.0.0.1', 'localhost', '::1'].includes(config.db.host),
  );
  assert.equal(config.db.database, 'cinema_core_db');
  await assert.rejects(
    db.transaction(async (trx) => {
      const repo = createAuthRepository(trx);
      const create = (email: string, tokenHash: string) =>
        repo.createCustomer({
          email,
          passwordHash: 'fixture-not-a-login-password',
          fullName: null,
          phoneNumber: null,
          verificationTokenHash: tokenHash,
        });
      const hash = () => hashToken(generateOpaqueToken());
      const email = `pending-${randomUUID()}@example.test`;
      const oldHash = hash();
      const pending = await create(email, oldHash);
      const deadline = async (id: string) => {
        const a = await trx('auth.accounts').where('user_id', id).first('verification_expires_at');
        return new Date(a.verification_expires_at).getTime();
      };
      const original = await deadline(pending.id);
      assert.equal(original - Date.parse(pending.createdAt), 900_000);
      await assert.rejects(create(email, hash()), { code: '23505' });
      const resent = hash();
      assert.equal(
        await repo.replaceOneTimeToken({
          userId: pending.id,
          purpose: 'email_verification',
          tokenHash: resent,
          expiresAt: new Date(Date.now() + 86400000),
        }),
        true,
      );
      assert.equal(await deadline(pending.id), original);
      const token = await trx('auth.one_time_tokens')
        .where('token_hash', resent)
        .first('expires_at');
      assert.equal(new Date(token.expires_at).getTime(), original);
      assert.equal(await repo.verifyEmail(oldHash), false);
      await trx('auth.accounts')
        .where('user_id', pending.id)
        .update({ verification_expires_at: trx.raw("clock_timestamp() - interval '1 second'") });
      assert.equal(await repo.verifyEmail(resent), false);
      assert.equal(
        await repo.replaceOneTimeToken({
          userId: pending.id,
          purpose: 'email_verification',
          tokenHash: hash(),
          expiresAt: new Date(),
        }),
        false,
      );
      const freshHash = hash();
      const fresh = await create(email, freshHash);
      assert.notEqual(fresh.id, pending.id);
      for (const table of [
        'core.user_profiles',
        'auth.accounts',
        'auth.user_roles',
        'auth.one_time_tokens',
      ]) {
        assert.equal(await trx(table).where('user_id', pending.id).first(), undefined);
      }
      assert.equal(await trx('core.users').where('id', pending.id).first(), undefined);
      assert.equal(await repo.verifyEmail(resent), false);
      assert.equal(await repo.verifyEmail(freshHash), true);
      assert.equal(await repo.verifyEmail(freshHash), false);
      await assert.rejects(create(email, hash()), { code: '23505' });
      const expired = await create(`expired-${randomUUID()}@example.test`, hash());
      await trx('auth.accounts')
        .where('user_id', expired.id)
        .update({ verification_expires_at: trx.raw("clock_timestamp() - interval '1 second'") });
      // Cleanup also removes pre-existing expired rows within this rollback-only transaction.
      while ((await repo.cleanupExpiredRegistrations()) > 0) {
        /* drain batches */
      }
      assert.equal(await trx('core.users').where('id', expired.id).first(), undefined);
      assert.equal((await repo.findAccountById(fresh.id))?.emailVerified, true);
      console.log(
        'PASS: 15-minute reservation, resend, stale token, reclaim, cascade, cleanup, verified protection',
      );
      throw rollback;
    }),
    (err: unknown) => err === rollback,
  );
} finally {
  await db.destroy();
}
